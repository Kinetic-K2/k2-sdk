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
  58: { name: "SameAssetPositionNotEnabled", meaning: "The reserve does not allow the same asset as collateral and debt." },
  59: { name: "StrategyCheckpointRequired", meaning: "The strategy needs a checkpoint." },
  60: { name: "StrategyHistoryUnavailable", meaning: "The required strategy history is unavailable." },
  61: { name: "MaxUserReservesExceeded", meaning: "The account would exceed its reserve limit." },
  62: { name: "Reserved", meaning: "Legacy router code reserved for ReentrancyDetected." },
  63: { name: "RecipientIsAToken", meaning: "The recipient is the aToken contract." },
  64: { name: "RecipientIsDebtToken", meaning: "The recipient is the debt token contract." },
  65: { name: "RepayWouldLeaveDust", meaning: "Repayment would leave debt below the minimum." },
  66: { name: "DebtTokenBurnFailed", meaning: "The debt token burn failed." },
  67: { name: "MaxReservesReached", meaning: "The router reached its reserve limit." },
  68: { name: "CannotDropActiveReserve", meaning: "The reserve is still active." },
  69: { name: "LiquidationWouldLeaveDust", meaning: "Liquidation would leave debt below the minimum." },
  70: { name: "InvalidAssetPair", meaning: "The asset pair is invalid." },
  71: { name: "InvalidInterestRateMode", meaning: "The interest rate mode is unsupported." },
  72: { name: "SwapCallFailed", meaning: "The swap invocation failed." },
  73: { name: "InvalidSwapParams", meaning: "The swap parameters are invalid." },
  74: { name: "BorrowWouldLeaveDust", meaning: "Borrowing would leave debt below the minimum." },
  75: { name: "Reserved", meaning: "No KineticRouterError variant is assigned to this code." },
  76: { name: "DexFactoryLookupFailed", meaning: "The exchange factory lookup failed." },
  77: { name: "SwapFeeExceedsOutput", meaning: "The swap fee exceeds the output." }
};

const ORACLE_ERRORS: Record<number, KineticErrorInfo> = {
  1: { name: "AssetPriceNotFound", meaning: "The price is unavailable." },
  2: { name: "PriceSourceNotSet", meaning: "No price source is configured." },
  3: { name: "InvalidPriceSource", meaning: "The price source is invalid." },
  4: { name: "PriceTooOld", meaning: "The price is stale." },
  5: { name: "PriceHeartbeatExceeded", meaning: "The price exceeded its heartbeat interval." },
  6: { name: "NotInitialized", meaning: "The oracle is uninitialized." },
  7: { name: "AssetNotWhitelisted", meaning: "The asset is not permitted." },
  8: { name: "AssetDisabled", meaning: "The asset is disabled." },
  9: { name: "OracleQueryFailed", meaning: "The oracle query failed." },
  10: { name: "InvalidCalculation", meaning: "The calculation is invalid." },
  11: { name: "FallbackNotImplemented", meaning: "No fallback is implemented." },
  12: { name: "AlreadyInitialized", meaning: "The oracle is already initialized." },
  13: { name: "AssetAlreadyWhitelisted", meaning: "The asset is already permitted." },
  14: { name: "Unauthorized", meaning: "The caller is unauthorized." },
  15: { name: "PriceManipulationDetected", meaning: "The price failed the manipulation check." },
  18: { name: "MathOverflow", meaning: "An oracle calculation overflowed." },
  19: { name: "InvalidPrice", meaning: "The price is invalid." },
  20: { name: "InvalidConfig", meaning: "The oracle configuration is invalid." },
  21: { name: "SourceCallFailed", meaning: "The price source call failed." },
  22: { name: "RatioPolicyViolation", meaning: "The price ratio violates policy." }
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

export function decodeContractError(simulationOrTxError: unknown, contract: "router" | "oracle" = "router"): DecodedContractError | null {
  const text = errorText(simulationOrTxError);
  const match =
    text.match(/Error\(Contract,\s*#?(\d+)\)/i) ??
    text.match(/ContractError\(\s*#?(\d+)\s*\)/i) ??
    text.match(/contract error[^\d#]*#?(\d+)/i);
  if (!match?.[1]) {
    return null;
  }
  const code = Number(match[1]);
  const info = (contract === "oracle" ? ORACLE_ERRORS : KINETIC_ERRORS)[code];
  return info ? { code, ...info } : null;
}
