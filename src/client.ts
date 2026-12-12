import { type SorobanInvokeSpec } from "./builders.js";
import {
  execute as executePlan,
  simulatePlan as previewPlan,
  type K2ExecutionResult,
  type K2PlanSimulationResult
} from "./execute.js";
import { type K2Manifest } from "./manifest.js";
import { getMarket as readMarket, getMarkets as readMarkets, type K2Market } from "./market.js";
import {
  planBorrow as buildBorrowPlan,
  planClaimRewards as buildClaimRewardsPlan,
  planRepay as buildRepayPlan,
  planSetCollateral as buildSetCollateralPlan,
  planSupply as buildSupplyPlan,
  planWithdraw as buildWithdrawPlan,
  type K2Signer,
  type K2TxPlan
} from "./plans.js";
import { getPosition as readPosition, type K2Position } from "./position.js";
import {
  getLatestLedger as readLatestLedger,
  readContract,
  simulate as simulateContract,
  submitAndConfirm,
  type K2RpcConfig,
  type K2Simulation,
  type K2Submission
} from "./rpc.js";
import { MAINNET } from "./networks/mainnet.js";

export type K2ClientConfig = {
  manifest: K2Manifest;
  rpcUrls?: string[];
  sourceAccount?: string;
};

export class K2Client {
  readonly manifest: K2Manifest;
  readonly rpcConfig: K2RpcConfig;

  constructor(config: K2ClientConfig) {
    this.manifest = config.manifest;
    this.rpcConfig = {
      rpcUrls: config.rpcUrls ?? config.manifest.rpcUrls,
      networkPassphrase: config.manifest.networkPassphrase,
      oracleContractId: config.manifest.contracts.oracle,
      ...(config.sourceAccount ? { sourceAccount: config.sourceAccount } : {})
    };
  }

  static mainnet(overrides: { rpcUrls?: string[]; sourceAccount?: string } = {}): K2Client {
    return new K2Client({ manifest: MAINNET, ...overrides });
  }

  read<T = unknown>(spec: SorobanInvokeSpec): Promise<T> {
    return readContract<T>(this.rpcConfig, spec);
  }

  simulate(sourceAccount: string, spec: SorobanInvokeSpec): Promise<K2Simulation> {
    return simulateContract(this.rpcConfig, sourceAccount, spec);
  }

  submitSigned(signedXdr: string): Promise<K2Submission> {
    return submitAndConfirm(this.rpcConfig, signedXdr);
  }

  getLatestLedger(): Promise<number> {
    return readLatestLedger(this.rpcConfig);
  }

  getMarkets(): Promise<K2Market[]> {
    return readMarkets(this);
  }

  getMarket(symbolOrAsset: string): Promise<K2Market> {
    return readMarket(this, symbolOrAsset);
  }

  getPosition(account: string): Promise<K2Position> {
    return readPosition(this, account);
  }

  planSupply(input: { account: string; asset: string; amount: string | "max" }): Promise<K2TxPlan> {
    return buildSupplyPlan(this, input);
  }

  planWithdraw(input: { account: string; asset: string; amount: string | "max" }): Promise<K2TxPlan> {
    return buildWithdrawPlan(this, input);
  }

  planBorrow(input: { account: string; asset: string; amount: string }): Promise<K2TxPlan & { requiresTrustline: boolean }> {
    return buildBorrowPlan(this, input);
  }

  planRepay(input: { account: string; asset: string; amount: string | "max" }): Promise<K2TxPlan> {
    return buildRepayPlan(this, input);
  }

  planSetCollateral(input: { account: string; asset: string; enabled: boolean }): Promise<K2TxPlan> {
    return buildSetCollateralPlan(this, input);
  }

  planClaimRewards(input: { account: string; symbols: string[] }): Promise<K2TxPlan> {
    return buildClaimRewardsPlan(this, input);
  }

  execute(plan: K2TxPlan, signer: K2Signer, account: string): Promise<K2ExecutionResult> {
    return executePlan(this, plan, signer, account);
  }

  simulatePlan(plan: K2TxPlan, account: string): Promise<K2PlanSimulationResult> {
    return previewPlan(this, plan, account);
  }
}
