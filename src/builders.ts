import { type xdr } from "@stellar/stellar-sdk";
import { K2ValidationError } from "./errors.js";
import { type K2Manifest, reserveForSymbol } from "./manifest.js";
import { U128_MAX } from "./units.js";

export type SorobanArg =
  | { type: "address"; value: string }
  | { type: "u128"; value: string }
  | { type: "i128"; value: string }
  | { type: "u32"; value: number }
  | { type: "u64"; value: string }
  | { type: "bool"; value: boolean }
  | { type: "addressVec"; value: string[] }
  | { type: "scVal"; value: xdr.ScVal };

export type SorobanInvokeSpec = {
  contractId: string;
  functionName: string;
  args: SorobanArg[];
  networkPassphrase: string;
};

export type LendingBuildInput = {
  manifest: K2Manifest;
  asset: string;
  caller: string;
  amount: bigint;
  repayFullDebt?: boolean;
  withdrawFullBalance?: boolean;
};

function checkedU128(value: bigint, label = "amount"): SorobanArg {
  if (value < 0n || value > U128_MAX) {
    throw new K2ValidationError(`${label} must fit in an unsigned 128-bit integer.`);
  }
  return { type: "u128", value: value.toString() };
}

function checkedI128(value: bigint, label = "amount"): SorobanArg {
  const maximum = (1n << 127n) - 1n;
  if (value < 0n || value > maximum) {
    throw new K2ValidationError(`${label} must fit in a signed 128-bit integer.`);
  }
  return { type: "i128", value: value.toString() };
}

export function buildTokenBalance(manifest: K2Manifest, asset: string, account: string): SorobanInvokeSpec {
  const reserve = reserveForSymbol(manifest, asset);
  return {
    contractId: reserve.underlying,
    functionName: "balance",
    args: [{ type: "address", value: account }],
    networkPassphrase: manifest.networkPassphrase
  };
}

export function buildTokenName(manifest: K2Manifest, asset: string): SorobanInvokeSpec {
  const reserve = reserveForSymbol(manifest, asset);
  return {
    contractId: reserve.underlying,
    functionName: "name",
    args: [],
    networkPassphrase: manifest.networkPassphrase
  };
}

export function buildSuppliedBalance(manifest: K2Manifest, asset: string, account: string): SorobanInvokeSpec {
  const reserve = reserveForSymbol(manifest, asset);
  return {
    contractId: reserve.aToken,
    functionName: "balance",
    args: [{ type: "address", value: account }],
    networkPassphrase: manifest.networkPassphrase
  };
}

export function buildReserveData(manifest: K2Manifest, asset: string): SorobanInvokeSpec {
  const reserve = reserveForSymbol(manifest, asset);
  return {
    contractId: manifest.contracts.router,
    functionName: "get_reserve_data",
    args: [{ type: "address", value: reserve.underlying }],
    networkPassphrase: manifest.networkPassphrase
  };
}

export function buildCurrentReserveData(manifest: K2Manifest, asset: string): SorobanInvokeSpec {
  const reserve = reserveForSymbol(manifest, asset);
  return {
    contractId: manifest.contracts.router,
    functionName: "get_current_reserve_data",
    args: [{ type: "address", value: reserve.underlying }],
    networkPassphrase: manifest.networkPassphrase
  };
}

export function buildTokenAllowance(manifest: K2Manifest, asset: string, owner: string): SorobanInvokeSpec {
  const reserve = reserveForSymbol(manifest, asset);
  return {
    contractId: reserve.underlying,
    functionName: "allowance",
    args: [
      { type: "address", value: owner },
      { type: "address", value: manifest.contracts.router }
    ],
    networkPassphrase: manifest.networkPassphrase
  };
}

export function buildTokenApprove(
  manifest: K2Manifest,
  asset: string,
  owner: string,
  amount: bigint,
  expirationLedger: number
): SorobanInvokeSpec {
  const reserve = reserveForSymbol(manifest, asset);
  if (!Number.isInteger(expirationLedger) || expirationLedger <= 0 || expirationLedger > 0xffffffff) {
    throw new K2ValidationError("Approval expiration ledger must fit in a positive u32.");
  }
  return {
    contractId: reserve.underlying,
    functionName: "approve",
    args: [
      { type: "address", value: owner },
      { type: "address", value: manifest.contracts.router },
      checkedI128(amount),
      { type: "u32", value: expirationLedger }
    ],
    networkPassphrase: manifest.networkPassphrase
  };
}

export function buildSupply(input: LendingBuildInput): SorobanInvokeSpec {
  const reserve = reserveForSymbol(input.manifest, input.asset);
  return {
    contractId: input.manifest.contracts.router,
    functionName: "supply",
    args: [
      { type: "address", value: input.caller },
      { type: "address", value: reserve.underlying },
      checkedU128(input.amount),
      { type: "address", value: input.caller },
      { type: "u32", value: 0 }
    ],
    networkPassphrase: input.manifest.networkPassphrase
  };
}

export function buildWithdraw(input: LendingBuildInput): SorobanInvokeSpec {
  const reserve = reserveForSymbol(input.manifest, input.asset);
  return {
    contractId: input.manifest.contracts.router,
    functionName: "withdraw",
    args: [
      { type: "address", value: input.caller },
      { type: "address", value: reserve.underlying },
      checkedU128(input.withdrawFullBalance ? U128_MAX : input.amount),
      { type: "address", value: input.caller }
    ],
    networkPassphrase: input.manifest.networkPassphrase
  };
}

export function buildBorrow(input: LendingBuildInput): SorobanInvokeSpec {
  const reserve = reserveForSymbol(input.manifest, input.asset);
  return {
    contractId: input.manifest.contracts.router,
    functionName: "borrow",
    args: [
      { type: "address", value: input.caller },
      { type: "address", value: reserve.underlying },
      checkedU128(input.amount),
      { type: "u32", value: 1 },
      { type: "u32", value: 0 },
      { type: "address", value: input.caller }
    ],
    networkPassphrase: input.manifest.networkPassphrase
  };
}

export function buildRepay(input: LendingBuildInput): SorobanInvokeSpec {
  const reserve = reserveForSymbol(input.manifest, input.asset);
  return {
    contractId: input.manifest.contracts.router,
    functionName: "repay",
    args: [
      { type: "address", value: input.caller },
      { type: "address", value: reserve.underlying },
      checkedU128(input.repayFullDebt ? U128_MAX : input.amount),
      { type: "u32", value: 1 },
      { type: "address", value: input.caller }
    ],
    networkPassphrase: input.manifest.networkPassphrase
  };
}

export function buildCollateralToggle(
  manifest: K2Manifest,
  asset: string,
  caller: string,
  useAsCollateral: boolean
): SorobanInvokeSpec {
  const reserve = reserveForSymbol(manifest, asset);
  return {
    contractId: manifest.contracts.router,
    functionName: "set_user_use_reserve_as_coll",
    args: [
      { type: "address", value: caller },
      { type: "address", value: reserve.underlying },
      { type: "bool", value: useAsCollateral }
    ],
    networkPassphrase: manifest.networkPassphrase
  };
}

export function buildClaimAllRewards(manifest: K2Manifest, symbols: string[], caller: string): SorobanInvokeSpec {
  const assets = [...new Set(symbols.flatMap((symbol) => {
    const reserve = reserveForSymbol(manifest, symbol);
    return [reserve.aToken, reserve.debtToken];
  }))];
  return {
    contractId: manifest.contracts.incentives,
    functionName: "claim_all_rewards",
    args: [
      { type: "address", value: caller },
      { type: "addressVec", value: assets },
      { type: "address", value: caller }
    ],
    networkPassphrase: manifest.networkPassphrase
  };
}
