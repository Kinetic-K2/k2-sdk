export type KineticErrorInfo = {
  name: string;
  meaning: string;
};

export const KINETIC_ERRORS: Record<number, KineticErrorInfo> = {
  1: { name: "InvalidAmount", meaning: "The amount is zero or invalid." },
  2: { name: "AssetNotActive", meaning: "The reserve is not active." },
  3: { name: "AssetFrozen", meaning: "The reserve is frozen." },
  4: { name: "AssetPaused", meaning: "The reserve is paused." },
  5: { name: "BorrowingNotEnabled", meaning: "Borrowing is disabled for the reserve." },
  6: { name: "Reserved", meaning: "No KineticRouterError variant is assigned to this code." },
  7: { name: "InsufficientCollateral", meaning: "The account does not have enough collateral." },
  8: { name: "HealthFactorTooLow", meaning: "The action would make the account health factor too low." },
  9: { name: "Reserved", meaning: "No KineticRouterError variant is assigned to this code." },
  10: { name: "PriceOracleNotFound", meaning: "The reserve does not have a price oracle." },
  11: { name: "InvalidLiquidation", meaning: "The liquidation request is invalid." },
  12: { name: "LiquidationAmountTooHigh", meaning: "The requested liquidation amount exceeds the allowed amount." },
  13: { name: "NoDebtOfRequestedType", meaning: "The account has no debt of the requested type." },
  14: { name: "InvalidFlashLoanParams", meaning: "The flash-loan parameters are invalid." },
  15: { name: "FlashLoanNotAuthorized", meaning: "The flash-loan caller is not authorized." },
  16: { name: "IsolationModeViolation", meaning: "The action violates isolation-mode rules." },
  17: { name: "PriceOracleInvocationFailed", meaning: "The router could not invoke the price oracle." },
  18: { name: "PriceOracleError", meaning: "The price oracle rejected the price request." },
  19: { name: "SupplyCapExceeded", meaning: "The action would exceed the reserve supply cap." },
  20: { name: "BorrowCapExceeded", meaning: "The action would exceed the reserve borrow cap." },
  21: { name: "DebtCeilingExceeded", meaning: "The action would exceed the debt ceiling." },
  22: { name: "UserInIsolationMode", meaning: "The account is in isolation mode." },
  23: { name: "Reserved", meaning: "No KineticRouterError variant is assigned to this code." },
  24: { name: "ReserveNotFound", meaning: "The requested reserve does not exist." },
  25: { name: "UserNotFound", meaning: "The requested user state does not exist." },
  26: { name: "Unauthorized", meaning: "The caller is not authorized." },
  27: { name: "AlreadyInitialized", meaning: "The contract is already initialized." },
  28: { name: "NotInitialized", meaning: "The contract is not initialized." },
  29: { name: "ReserveAlreadyInitialized", meaning: "The reserve is already initialized." },
  30: { name: "FlashLoanExecutionFailed", meaning: "The flash-loan receiver call failed." },
  31: { name: "FlashLoanNotRepaid", meaning: "The flash loan was not repaid." },
  32: { name: "InsufficientFlashLoanLiquidity", meaning: "The reserve lacks flash-loan liquidity." },
  33: { name: "ATokenMintFailed", meaning: "The aToken mint operation failed." },
  34: { name: "DebtTokenMintFailed", meaning: "The debt-token mint operation failed." },
  35: { name: "UnderlyingTransferFailed", meaning: "An underlying-token transfer failed." },
  36: { name: "FlashLoanTransferFailed", meaning: "A flash-loan token transfer failed." },
  37: { name: "MathOverflow", meaning: "A checked arithmetic operation overflowed." },
  38: { name: "Expired", meaning: "The request expired." },
  39: { name: "InsufficientSwapOut", meaning: "The swap output is below the required minimum." },
  40: { name: "MinProfitNotMet", meaning: "The liquidation profit is below the required minimum." },
  41: { name: "TreasuryNotSet", meaning: "The treasury address is not configured." },
  42: { name: "InsufficientLiquidity", meaning: "The reserve does not have enough available liquidity." },
  43: { name: "AMMRequired", meaning: "The action requires an automated market maker adapter." },
  44: { name: "UnauthorizedAMM", meaning: "The automated market maker adapter is not authorized." },
  45: { name: "AdapterNotInitialized", meaning: "The swap adapter is not initialized." },
  46: { name: "ATokenBurnFailed", meaning: "The aToken burn operation failed." },
  47: { name: "WASMHashNotSet", meaning: "A required contract WASM hash is not configured." },
  48: { name: "TokenDeploymentFailed", meaning: "Token contract deployment failed." },
  49: { name: "TokenInitializationFailed", meaning: "Token contract initialization failed." },
  50: { name: "AddressNotWhitelisted", meaning: "The address is not permitted for this reserve." },
  51: { name: "NoPendingAdmin", meaning: "No pending administrator is configured." },
  52: { name: "InvalidPendingAdmin", meaning: "The pending administrator is invalid." },
  53: { name: "TokenCallFailed", meaning: "A token contract call failed." },
  54: { name: "Reserved", meaning: "No KineticRouterError variant is assigned to this code." },
  55: { name: "Reserved", meaning: "No KineticRouterError variant is assigned to this code." },
  56: { name: "CannotDeactivateActiveReserve", meaning: "The reserve cannot be deactivated while balances or debt remain." },
  57: { name: "ArchivedInterestRateParams", meaning: "The selected interest-rate parameters are archived." },
  58: { name: "SameAssetPositionNotEnabled", meaning: "The reserve does not allow the same asset as collateral and debt." }
};

export type DecodedContractError = KineticErrorInfo & { code: number };

export class K2ConfigError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "K2ConfigError";
  }
}

export class K2ValidationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "K2ValidationError";
  }
}

function errorText(value: unknown): string {
  if (value instanceof Error) {
    return [value.message, value.stack, value.cause ? errorText(value.cause) : ""].filter(Boolean).join("\n");
  }
  if (typeof value === "string") {
    return value;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function decodeContractError(simulationOrTxError: unknown): DecodedContractError | null {
  const text = errorText(simulationOrTxError);
  const match =
    text.match(/Error\(Contract,\s*#?(\d+)\)/i) ??
    text.match(/ContractError\(\s*#?(\d+)\s*\)/i) ??
    text.match(/contract error[^\d#]*#?(\d+)/i);
  if (!match?.[1]) {
    return null;
  }
  const code = Number(match[1]);
  const info = KINETIC_ERRORS[code];
  return info ? { code, ...info } : null;
}
