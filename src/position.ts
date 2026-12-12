import { type SorobanInvokeSpec } from "./builders.js";
import { K2ConfigError } from "./errors.js";
import { type K2ManifestReserve } from "./manifest.js";
import { type K2ReadClient, structField } from "./market.js";
import { U128_MAX, wadToNumber } from "./units.js";

export type K2Position = {
  accountData: {
    totalCollateralUsd: number;
    totalDebtUsd: number;
    availableBorrowsUsd: number;
    ltvBps: number;
    liquidationThresholdBps: number;
    healthFactor: number | null;
    healthFactorStatus: "noDebt" | "saturated" | "finite";
  };
  reserves: Array<{
    symbol: string;
    suppliedRaw: bigint;
    borrowedRaw: bigint;
    badDebtRaw: bigint | null;
    collateralEnabled: boolean;
  }>;
};

function readUnsigned(value: unknown, label: string): bigint {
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

function spec(client: K2ReadClient, contractId: string, functionName: string, args: SorobanInvokeSpec["args"] = []): SorobanInvokeSpec {
  return { contractId, functionName, args, networkPassphrase: client.manifest.networkPassphrase };
}

function configurationBitmap(raw: unknown): bigint {
  if (raw && typeof raw === "object") {
    const record = raw as Record<string, unknown>;
    return readUnsigned(record.data ?? record.Data ?? raw, "User configuration");
  }
  return readUnsigned(raw, "User configuration");
}

async function reservePosition(
  client: K2ReadClient,
  reserve: K2ManifestReserve,
  account: string,
  badDebtRaw: bigint | null,
  userConfiguration: bigint
): Promise<K2Position["reserves"][number]> {
  const reserveData = await client.read<Record<string, unknown>>(spec(
    client,
    client.manifest.contracts.router,
    "get_reserve_data",
    [{ type: "address", value: reserve.underlying }]
  ));
  const reserveIdRaw = structField(reserveData, "id", "Id");
  const reserveId = Number(readUnsigned(reserveIdRaw, `${reserve.symbol} reserve id`));
  if (!Number.isInteger(reserveId) || reserveId < 0 || reserveId >= 64) {
    throw new K2ConfigError(`${reserve.symbol} reserve id must be from 0 through 63.`);
  }

  const variableBorrowIndex = readUnsigned(
    await client.read(spec(
      client,
      client.manifest.contracts.router,
      "get_current_var_borrow_idx",
      [{ type: "address", value: reserve.underlying }]
    )),
    `${reserve.symbol} variable borrow index`
  );
  const [supplied, borrowed] = await Promise.all([
    client.read(spec(client, reserve.aToken, "balance", [{ type: "address", value: account }])),
    client.read(spec(client, reserve.debtToken, "balance_of_with_index", [
      { type: "address", value: account },
      { type: "u128", value: variableBorrowIndex.toString() }
    ]))
  ]);

  return {
    symbol: reserve.symbol,
    suppliedRaw: readUnsigned(supplied, `${reserve.symbol} supplied balance`),
    borrowedRaw: readUnsigned(borrowed, `${reserve.symbol} borrowed balance`),
    badDebtRaw,
    collateralEnabled: ((userConfiguration >> BigInt(reserveId * 2)) & 1n) === 1n
  };
}

export async function getPosition(client: K2ReadClient, account: string): Promise<K2Position> {
  const addressArg = [{ type: "address", value: account }] as SorobanInvokeSpec["args"];
  const [rawAccountData, rawConfiguration, badDebts] = await Promise.all([
    client.read<Record<string, unknown>>(spec(client, client.manifest.contracts.router, "get_user_account_data", addressArg)),
    client.read(spec(client, client.manifest.contracts.router, "get_user_configuration", addressArg)),
    client.read(spec(client, client.manifest.contracts.router, "get_user_bad_debts", addressArg)).catch(() => null)
  ]);
  if (badDebts != null && !(badDebts instanceof Map) &&
      (typeof badDebts !== "object" || ![Object.prototype, null].includes(Object.getPrototypeOf(badDebts)))) {
    throw new K2ConfigError("Invalid user bad debt map.");
  }
  const totalCollateral = readUnsigned(
    structField(rawAccountData, "total_collateral_base", "totalCollateralBase"),
    "Total collateral"
  );
  const totalDebt = readUnsigned(structField(rawAccountData, "total_debt_base", "totalDebtBase"), "Total debt");
  const healthFactor = readUnsigned(structField(rawAccountData, "health_factor", "healthFactor"), "Health factor");
  const userConfiguration = configurationBitmap(rawConfiguration);

  return {
    accountData: {
      totalCollateralUsd: wadToNumber(totalCollateral),
      totalDebtUsd: wadToNumber(totalDebt),
      availableBorrowsUsd: wadToNumber(readUnsigned(
        structField(rawAccountData, "available_borrows_base", "availableBorrowsBase"),
        "Available borrows"
      )),
      ltvBps: Number(readUnsigned(structField(rawAccountData, "ltv", "ltv"), "Account LTV")),
      liquidationThresholdBps: Number(readUnsigned(
        structField(rawAccountData, "current_liquidation_threshold", "currentLiquidationThreshold"),
        "Liquidation threshold"
      )),
      healthFactor: totalDebt === 0n || healthFactor === U128_MAX ? null : wadToNumber(healthFactor),
      healthFactorStatus: totalDebt === 0n ? "noDebt" : healthFactor === U128_MAX ? "saturated" : "finite"
    },
    reserves: await Promise.all(
      client.manifest.reserves.map((reserve) => {
        const asset = reserve.underlying;
        let badDebtRaw: bigint | null = null;
        if (badDebts != null) {
          const present = badDebts instanceof Map ? badDebts.has(asset) : Object.hasOwn(badDebts, asset);
          const principal = badDebts instanceof Map ? badDebts.get(asset) : (badDebts as Record<string, unknown>)[asset];
          if (!present) badDebtRaw = 0n;
          else if (principal != null) badDebtRaw = readUnsigned(principal, `${reserve.symbol} bad debt`);
        }
        return reservePosition(client, reserve, account, badDebtRaw, userConfiguration);
      })
    )
  };
}
