import {
  buildBorrow,
  buildClaimAllRewards,
  buildCollateralToggle,
  buildRepay,
  buildSupply,
  buildTokenAllowance,
  buildTokenApprove,
  buildTokenBalance,
  buildTokenName,
  buildWithdraw,
  type SorobanInvokeSpec
} from "./builders.js";
import { K2ConfigError, K2ValidationError } from "./errors.js";
import { type K2Manifest, reserveForSymbol } from "./manifest.js";
import { type K2ReadClient } from "./market.js";
import { toRawAmount, U128_MAX } from "./units.js";

export type K2Signer = (
  unsignedXdr: string,
  context: { networkPassphrase: string; address: string }
) => Promise<string>;

export type K2TxStep = {
  kind: "approve" | "supply" | "withdraw" | "borrow" | "repay" | "setCollateral" | "claimRewards";
  spec: SorobanInvokeSpec;
};

export type K2TxPlan = {
  steps: K2TxStep[];
};

export type K2PlanningClient = K2ReadClient & {
  getLatestLedger(): Promise<number>;
};

type AmountInput = {
  account: string;
  asset: string;
  amount: string | "max";
};

export function classicAssetFromTokenName(name: string): { code: string; issuer: string } | null {
  const match = /^([A-Za-z0-9]{1,12}):(G[A-Z2-7]{55})$/.exec(name);
  return match ? { code: match[1]!, issuer: match[2]! } : null;
}

function unsignedInteger(value: unknown, label: string): bigint {
  if (typeof value === "bigint" && value >= 0n) {
    return value;
  }
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) {
    return BigInt(value);
  }
  if (typeof value === "string" && /^\d+$/.test(value)) {
    return BigInt(value);
  }
  throw new K2ConfigError(`${label} is not a readable unsigned integer.`);
}

function positiveRawAmount(amount: string, decimals: number): bigint {
  let raw: bigint;
  try {
    raw = toRawAmount(amount, decimals);
  } catch (cause) {
    if (cause instanceof K2ValidationError) {
      throw cause;
    }
    throw new K2ValidationError(`Invalid amount ${amount}.`, { cause });
  }
  if (raw <= 0n) {
    throw new K2ValidationError("Amount must be greater than zero.");
  }
  return raw;
}

async function walletBalance(client: K2PlanningClient, account: string, asset: string): Promise<bigint> {
  try {
    return unsignedInteger(
      await client.read(buildTokenBalance(client.manifest, asset, account)),
      `${asset} wallet balance`
    );
  } catch (error) {
    if (/Error\(Contract,\s*#?13\)|Contract error 13/i.test(error instanceof Error ? error.message : String(error))) {
      return 0n;
    }
    throw error;
  }
}

async function approvalStep(
  client: K2PlanningClient,
  account: string,
  asset: string,
  amount: bigint
): Promise<K2TxStep | null> {
  const allowance = unsignedInteger(
    await client.read(buildTokenAllowance(client.manifest, asset, account)),
    `${asset} router allowance`
  );
  if (allowance >= amount) {
    return null;
  }
  const latestLedger = await client.getLatestLedger();
  return {
    kind: "approve",
    spec: buildTokenApprove(client.manifest, asset, account, amount, latestLedger + 500_000)
  };
}

export async function planSupply(client: K2PlanningClient, input: AmountInput): Promise<K2TxPlan> {
  const reserve = reserveForSymbol(client.manifest, input.asset);
  const amount = input.amount === "max"
    ? await walletBalance(client, input.account, reserve.symbol)
    : positiveRawAmount(input.amount, reserve.decimals);
  if (amount <= 0n) {
    throw new K2ValidationError("Supply amount must be greater than zero.");
  }
  const approve = await approvalStep(client, input.account, reserve.symbol, amount);
  return {
    steps: [
      ...(approve ? [approve] : []),
      {
        kind: "supply",
        spec: buildSupply({ manifest: client.manifest, asset: reserve.symbol, caller: input.account, amount })
      }
    ]
  };
}

export async function planWithdraw(client: K2PlanningClient, input: AmountInput): Promise<K2TxPlan> {
  const reserve = reserveForSymbol(client.manifest, input.asset);
  const withdrawFullBalance = input.amount === "max";
  const amount = withdrawFullBalance ? U128_MAX : positiveRawAmount(input.amount, reserve.decimals);
  return {
    steps: [{
      kind: "withdraw",
      spec: buildWithdraw({
        manifest: client.manifest,
        asset: reserve.symbol,
        caller: input.account,
        amount,
        withdrawFullBalance
      })
    }]
  };
}

export async function hasTrustline(client: K2ReadClient, account: string, symbol: string): Promise<boolean> {
  const reserve = reserveForSymbol(client.manifest, symbol);
  const name = await client.read<unknown>(buildTokenName(client.manifest, reserve.symbol));
  const classicAsset = typeof name === "string" ? classicAssetFromTokenName(name) : null;
  if (!classicAsset) {
    return true;
  }
  let response: Response;
  try {
    response = await fetch(`https://horizon.stellar.org/accounts/${encodeURIComponent(account)}`, {
      headers: { Accept: "application/json" }
    });
  } catch (cause) {
    throw new K2ConfigError("Could not check the Stellar trustline.", { cause });
  }
  if (response.status === 404) {
    return false;
  }
  if (!response.ok) {
    throw new K2ConfigError(`Stellar account request returned HTTP ${response.status}.`);
  }
  const json = await response.json() as { balances?: Array<{ asset_code?: string; asset_issuer?: string }> };
  return json.balances?.some(
    (balance) => balance.asset_code === classicAsset.code && balance.asset_issuer === classicAsset.issuer
  ) ?? false;
}

export async function planBorrow(
  client: K2PlanningClient,
  input: Omit<AmountInput, "amount"> & { amount: string }
): Promise<K2TxPlan & { requiresTrustline: boolean }> {
  const reserve = reserveForSymbol(client.manifest, input.asset);
  const amount = positiveRawAmount(input.amount, reserve.decimals);
  return {
    steps: [{
      kind: "borrow",
      spec: buildBorrow({ manifest: client.manifest, asset: reserve.symbol, caller: input.account, amount })
    }],
    requiresTrustline: !(await hasTrustline(client, input.account, reserve.symbol))
  };
}

export async function planRepay(client: K2PlanningClient, input: AmountInput): Promise<K2TxPlan> {
  const reserve = reserveForSymbol(client.manifest, input.asset);
  const repayFullDebt = input.amount === "max";
  const amount = repayFullDebt ? U128_MAX : positiveRawAmount(input.amount, reserve.decimals);
  const approvalAmount = repayFullDebt
    ? await walletBalance(client, input.account, reserve.symbol)
    : amount;
  const approve = approvalAmount > 0n
    ? await approvalStep(client, input.account, reserve.symbol, approvalAmount)
    : null;
  return {
    steps: [
      ...(approve ? [approve] : []),
      {
        kind: "repay",
        spec: buildRepay({
          manifest: client.manifest,
          asset: reserve.symbol,
          caller: input.account,
          amount,
          repayFullDebt
        })
      }
    ]
  };
}

export async function planSetCollateral(
  client: K2PlanningClient,
  input: { account: string; asset: string; enabled: boolean }
): Promise<K2TxPlan> {
  const reserve = reserveForSymbol(client.manifest, input.asset);
  return {
    steps: [{
      kind: "setCollateral",
      spec: buildCollateralToggle(client.manifest, reserve.symbol, input.account, input.enabled)
    }]
  };
}

export async function planClaimRewards(
  client: K2PlanningClient,
  input: { account: string; symbols: string[] }
): Promise<K2TxPlan> {
  if (input.symbols.length === 0) {
    throw new K2ValidationError("Claim rewards requires at least one reserve symbol.");
  }
  input.symbols.forEach((symbol) => reserveForSymbol(client.manifest, symbol));
  return {
    steps: [{
      kind: "claimRewards",
      spec: buildClaimAllRewards(client.manifest, input.symbols, input.account)
    }]
  };
}
