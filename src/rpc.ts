import {
  Account,
  Address,
  Contract,
  Keypair,
  Transaction,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr
} from "@stellar/stellar-sdk";
import { type SorobanArg, type SorobanInvokeSpec } from "./builders.js";
import { decodeContractError, type DecodedContractError } from "./errors.js";
import { U128_MAX } from "./units.js";

const DEFAULT_SOURCE_ACCOUNT = "GC4QMEH5CY5HAEZVC2XNTRV2XBPQWUX2WCV3ANU32HBFNCYIKWHGK7XQ";
const RPC_ATTEMPTS = 4;
const RPC_RETRY_DELAY_MS = 500;
const RPC_TIMEOUT_MS = 20_000;
const READ_THROTTLE_MS = 125;
const FINALITY_ATTEMPTS = 300;
const FINALITY_POLL_MS = 1_000;
const RESUBMIT_EVERY_ATTEMPTS = 12;
const INCLUSION_FEE_STROOPS = "10000";
const TRANSACTION_TIMEOUT_SECONDS = 20 * 60;

export type K2RpcConfig = {
  rpcUrls: string[];
  networkPassphrase: string;
  sourceAccount?: string;
  oracleContractId?: string;
};

export type K2Simulation = {
  unsignedXdr: string;
  preparedXdr: string;
  estimatedFeeStroops: string;
  latestLedger: number;
};

export type K2Submission = {
  hash: string;
  ledger: number;
  status: "confirmed";
};

export class K2RpcError extends Error {
  readonly phase: "simulate" | "submit" | "confirm";
  readonly contractError: DecodedContractError | null;

  constructor(phase: "simulate" | "submit" | "confirm", message: string, cause: unknown, contract: "router" | "oracle" = "router") {
    const decoded = decodeContractError(cause, contract);
    super(decoded ? `${message} Contract error ${decoded.code} (${decoded.name}): ${decoded.meaning}` : message, { cause });
    this.name = "K2RpcError";
    this.phase = phase;
    this.contractError = decoded;
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function isRetryable(error: unknown): boolean {
  return /\b429\b|too many requests|rate limit|timeout|timed out|failed to fetch|fetch failed|network request failed|network error|socket hang up|bad gateway|service unavailable|gateway timeout|try_again_later|try again later|behind required ledger|last known ledger closed is too high|could not query captive core|http request failed with non-200 status code|contractcomputev0 is not present in the snapshot/i.test(errorMessage(error));
}

function serverFor(rpcUrl: string): rpc.Server {
  return new rpc.Server(rpcUrl, { allowHttp: false, timeout: RPC_TIMEOUT_MS });
}

function uniqueRpcUrls(config: K2RpcConfig): string[] {
  if (config.rpcUrls.length === 0) {
    throw new K2RpcError("simulate", "At least one Stellar RPC URL is required.", new Error("Empty rpcUrls"));
  }
  return [...new Set(config.rpcUrls)];
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function withRetry<T>(operation: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < RPC_ATTEMPTS; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (!isRetryable(error) || attempt === RPC_ATTEMPTS - 1) {
        throw error;
      }
      await sleep(RPC_RETRY_DELAY_MS * 2 ** attempt);
    }
  }
  throw lastError;
}

async function withFallback<T>(config: K2RpcConfig, operation: (server: rpc.Server, rpcUrl: string) => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (const rpcUrl of uniqueRpcUrls(config)) {
    try {
      return await operation(serverFor(rpcUrl), rpcUrl);
    } catch (error) {
      lastError = error;
      if (!isRetryable(error)) {
        throw error;
      }
    }
  }
  throw lastError ?? new Error("No Stellar RPC endpoint accepted the request.");
}

function sorobanArgToScVal(arg: SorobanArg): xdr.ScVal {
  switch (arg.type) {
    case "address":
      return Address.fromString(arg.value).toScVal();
    case "addressVec":
      return xdr.ScVal.scvVec(arg.value.map((value) => Address.fromString(value).toScVal()));
    case "scVal":
      return arg.value;
    case "u128": {
      const value = BigInt(arg.value);
      if (value < 0n || value > U128_MAX) {
        throw new Error("Soroban u128 argument is out of range.");
      }
      return nativeToScVal(value, { type: "u128" });
    }
    case "i128":
      return nativeToScVal(BigInt(arg.value), { type: "i128" });
    case "u32":
      return nativeToScVal(arg.value, { type: "u32" });
    case "u64":
      return nativeToScVal(BigInt(arg.value), { type: "u64" });
    case "bool":
      return nativeToScVal(arg.value, { type: "bool" });
  }
}

async function loadSourceAccount(server: rpc.Server, sourceAccount: string): Promise<Account> {
  const ledgerKey = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({
    accountId: Keypair.fromPublicKey(sourceAccount).xdrPublicKey()
  }));
  const entry = await withRetry(() => server.getLedgerEntry(ledgerKey));
  return new Account(sourceAccount, entry.val.account().seqNum().toString());
}

function buildInvocation(config: K2RpcConfig, sourceAccount: Account, spec: SorobanInvokeSpec): Transaction {
  if (config.networkPassphrase !== spec.networkPassphrase) {
    throw new Error("Invocation network passphrase does not match the RPC configuration.");
  }
  const account = new Account(sourceAccount.accountId(), sourceAccount.sequenceNumber());
  return new TransactionBuilder(account, {
    fee: INCLUSION_FEE_STROOPS,
    networkPassphrase: config.networkPassphrase
  })
    .addOperation(new Contract(spec.contractId).call(spec.functionName, ...spec.args.map(sorobanArgToScVal)))
    .setTimeout(TRANSACTION_TIMEOUT_SECONDS)
    .build();
}

let readQueue: Promise<void> = Promise.resolve();

async function throttleRead(): Promise<void> {
  const previous = readQueue;
  let release: (() => void) | undefined;
  readQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  await sleep(READ_THROTTLE_MS);
  release?.();
}

export async function readContract<T = unknown>(config: K2RpcConfig, spec: SorobanInvokeSpec): Promise<T> {
  try {
    return await withFallback(config, async (server) => {
      await throttleRead();
      const source = await loadSourceAccount(server, config.sourceAccount ?? DEFAULT_SOURCE_ACCOUNT);
      const transaction = buildInvocation(config, source, spec);
      const simulation = await withRetry(() => server.simulateTransaction(transaction));
      if (rpc.Api.isSimulationError(simulation)) {
        throw new Error(errorMessage(simulation.error));
      }
      if (!simulation.result) {
        throw new Error(`Read simulation returned no value for ${spec.functionName}.`);
      }
      return scValToNative(simulation.result.retval) as T;
    });
  } catch (cause) {
    if (cause instanceof K2RpcError) {
      throw cause;
    }
    throw new K2RpcError("simulate", `Could not read ${spec.contractId}.${spec.functionName}.`, cause,
      spec.contractId === config.oracleContractId ? "oracle" : "router");
  }
}

export async function getLatestLedger(config: K2RpcConfig): Promise<number> {
  try {
    return await withFallback(config, async (server) => (await withRetry(() => server.getLatestLedger())).sequence);
  } catch (cause) {
    throw new K2RpcError("simulate", "Could not read the latest Stellar ledger.", cause);
  }
}

export async function simulate(
  config: K2RpcConfig,
  sourceAccount: string,
  spec: SorobanInvokeSpec
): Promise<K2Simulation> {
  try {
    return await withFallback(config, async (server) => {
      const latestLedger = (await withRetry(() => server.getLatestLedger())).sequence;
      const source = await loadSourceAccount(server, sourceAccount);
      const transaction = buildInvocation(config, source, spec);
      const simulation = await withRetry(async () => {
        const result = await server.simulateTransaction(transaction);
        if (rpc.Api.isSimulationError(result)) {
          throw new Error(errorMessage(result.error));
        }
        return result;
      });
      const prepared = await withRetry(() => server.prepareTransaction(transaction));
      return {
        unsignedXdr: transaction.toXDR(),
        preparedXdr: prepared.toXDR(),
        estimatedFeeStroops: prepared.fee,
        latestLedger: simulation.latestLedger ?? latestLedger
      };
    });
  } catch (cause) {
    if (cause instanceof K2RpcError) {
      throw cause;
    }
    throw new K2RpcError("simulate", `Could not simulate ${spec.contractId}.${spec.functionName}.`, cause,
      spec.contractId === config.oracleContractId ? "oracle" : "router");
  }
}

async function submitToAll(config: K2RpcConfig, transaction: Transaction): Promise<string> {
  let acceptedHash: string | undefined;
  let lastError: unknown;
  for (const rpcUrl of uniqueRpcUrls(config)) {
    try {
      const response = await withRetry(async () => {
        const result = await serverFor(rpcUrl).sendTransaction(transaction);
        if (result.status === "TRY_AGAIN_LATER") {
          throw new Error("Stellar RPC returned TRY_AGAIN_LATER.");
        }
        return result;
      });
      if (response.status === "PENDING" || response.status === "DUPLICATE") {
        acceptedHash ??= response.hash;
      } else {
        lastError = new Error(`Stellar RPC rejected the transaction with ${response.status}.`);
      }
    } catch (error) {
      lastError = error;
    }
  }
  if (!acceptedHash) {
    throw lastError ?? new Error("No Stellar RPC endpoint accepted the transaction.");
  }
  return acceptedHash;
}

async function readFinalTransaction(config: K2RpcConfig, hash: string): Promise<rpc.Api.GetTransactionResponse> {
  let notFound: rpc.Api.GetTransactionResponse | undefined;
  let lastError: unknown;
  for (const rpcUrl of uniqueRpcUrls(config)) {
    try {
      const response = await withRetry(() => serverFor(rpcUrl).getTransaction(hash));
      if (response.status !== rpc.Api.GetTransactionStatus.NOT_FOUND) {
        return response;
      }
      notFound = response;
    } catch (error) {
      lastError = error;
    }
  }
  if (notFound) {
    return notFound;
  }
  throw lastError ?? new Error(`Could not read transaction ${hash}.`);
}

export async function submitAndConfirm(config: K2RpcConfig, signedXdr: string): Promise<K2Submission> {
  const transaction = new Transaction(signedXdr, config.networkPassphrase);
  let hash: string;
  try {
    hash = await submitToAll(config, transaction);
  } catch (cause) {
    throw new K2RpcError("submit", "Could not submit the signed transaction.", cause);
  }

  try {
    for (let attempt = 0; attempt < FINALITY_ATTEMPTS; attempt += 1) {
      const final = await readFinalTransaction(config, hash);
      if (final.status === rpc.Api.GetTransactionStatus.SUCCESS) {
        return { hash, ledger: final.ledger, status: "confirmed" };
      }
      if (final.status === rpc.Api.GetTransactionStatus.FAILED) {
        throw new Error(`Transaction ${hash} failed on ledger ${final.ledger}.`);
      }
      if ((attempt + 1) % RESUBMIT_EVERY_ATTEMPTS === 0) {
        await submitToAll(config, transaction);
      }
      await sleep(FINALITY_POLL_MS);
    }
    throw new Error(`Transaction ${hash} did not reach finality after ${FINALITY_ATTEMPTS} polls.`);
  } catch (cause) {
    throw new K2RpcError("confirm", `Could not confirm transaction ${hash}.`, cause);
  }
}
