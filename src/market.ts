import { type SorobanInvokeSpec } from "./builders.js";
import { K2ConfigError } from "./errors.js";
import { type K2Manifest, type K2ManifestReserve, reserveForSymbol } from "./manifest.js";
import { RAY, rayToPercent } from "./units.js";

export type K2ReadClient = {
  manifest: K2Manifest;
  read<T = unknown>(spec: SorobanInvokeSpec): Promise<T>;
};

export type DecodedReserveConfiguration = {
  ltvBps: number;
  liquidationThresholdBps: number;
  liquidationBonusBps: number;
  decimals: number;
  active: boolean;
  frozen: boolean;
  borrowingEnabled: boolean;
  paused: boolean;
  liveBackingRequired: boolean;
  flashloanEnabled: boolean;
  reserveFactorBps: number;
  minRemainingDebt: number;
  sameAssetMode: number;
  borrowCapWholeTokens: bigint;
  supplyCapWholeTokens: bigint;
};

export type K2Market = {
  symbol: string;
  underlying: string;
  aToken: string;
  debtToken: string;
  decimals: number;
  supplyApyPercent: number;
  borrowAprPercent: number;
  utilizationBps: number | null;
  supplierEarningsBps: number;
  ltvBps: number;
  liquidationThresholdBps: number;
  liquidationBonusBps: number;
  supplyCapWholeTokens: bigint;
  borrowCapWholeTokens: bigint;
  totalSuppliedRaw: bigint;
  totalBorrowedRaw: bigint;
  availableCashRaw: bigint | null;
  reserveDeficitRaw: bigint | null;
  rateModelLiquidityRaw: bigint | null;
  liquidityIndexRay: bigint;
  variableBorrowIndexRay: bigint;
  active: boolean;
  frozen: boolean;
  paused: boolean;
  borrowingEnabled: boolean;
};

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

export function structField(input: unknown, snakeCase: string, camelCase: string): unknown {
  if (!input || typeof input !== "object") {
    return undefined;
  }
  const record = input as Record<string, unknown>;
  return record[snakeCase] ?? record[camelCase];
}

export function decodeReserveConfiguration(raw: unknown): DecodedReserveConfiguration {
  const dataLow = unsignedInteger(structField(raw, "data_low", "dataLow"), "Reserve configuration data_low");
  const dataHigh = unsignedInteger(structField(raw, "data_high", "dataHigh"), "Reserve configuration data_high");
  return {
    ltvBps: Number(dataLow & 0x3fffn),
    liquidationThresholdBps: Number((dataLow >> 14n) & 0x3fffn),
    liquidationBonusBps: Number((dataLow >> 28n) & 0x3fffn),
    decimals: Number((dataLow >> 42n) & 0xffn),
    active: ((dataLow >> 50n) & 1n) === 1n,
    frozen: ((dataLow >> 51n) & 1n) === 1n,
    borrowingEnabled: ((dataLow >> 52n) & 1n) === 1n,
    paused: ((dataLow >> 53n) & 1n) === 1n,
    liveBackingRequired: ((dataLow >> 54n) & 1n) === 1n,
    flashloanEnabled: ((dataLow >> 56n) & 1n) === 1n,
    reserveFactorBps: Number((dataLow >> 57n) & 0x3fffn),
    minRemainingDebt: Number((dataLow >> 71n) & 0xffffffffn),
    sameAssetMode: Number((dataLow >> 103n) & 0x3n),
    borrowCapWholeTokens: dataHigh & 0xffffffffffffffffn,
    supplyCapWholeTokens: (dataHigh >> 64n) & 0xffffffffffffffffn
  };
}

function spec(manifest: K2Manifest, contractId: string, functionName: string, args: SorobanInvokeSpec["args"] = []): SorobanInvokeSpec {
  return { contractId, functionName, args, networkPassphrase: manifest.networkPassphrase };
}

async function optionalAmount(client: K2ReadClient, request: SorobanInvokeSpec): Promise<bigint | null> {
  const value = await client.read(request).catch(() => null);
  return value == null ? null : unsignedInteger(value, request.functionName);
}

function basisPoints(part: bigint, total: bigint): number {
  return total === 0n ? 0 : Number((part * 10_000n + total / 2n) / total);
}

async function loadMarket(client: K2ReadClient, reserve: K2ManifestReserve, protocolPaused: boolean): Promise<K2Market> {
  const reserveData = await client.read<Record<string, unknown>>(spec(
    client.manifest,
    client.manifest.contracts.router,
    "get_current_reserve_data",
    [{ type: "address", value: reserve.underlying }]
  ));
  const configuration = decodeReserveConfiguration(structField(reserveData, "configuration", "configuration"));
  if (configuration.decimals !== reserve.decimals) {
    throw new K2ConfigError(
      `${reserve.symbol} on-chain decimals ${configuration.decimals} do not match manifest decimals ${reserve.decimals}.`
    );
  }

  const liquidityIndexRay = unsignedInteger(
    structField(reserveData, "liquidity_index", "liquidityIndex"),
    `${reserve.symbol} liquidity index`
  );
  const variableBorrowIndexRay = unsignedInteger(
    structField(reserveData, "variable_borrow_index", "variableBorrowIndex"),
    `${reserve.symbol} variable borrow index`
  );
  const [scaledSupply, debt, availableCashRaw, reserveDeficitRaw] = await Promise.all([
    client.read(spec(client.manifest, reserve.aToken, "scaled_total_supply")),
    client.read(spec(
      client.manifest,
      reserve.debtToken,
      "total_supply_with_index",
      [{ type: "u128", value: variableBorrowIndexRay.toString() }]
    )),
    optionalAmount(client, spec(client.manifest, reserve.underlying, "balance", [
      { type: "address", value: reserve.aToken }
    ])),
    optionalAmount(client, spec(client.manifest, client.manifest.contracts.router, "get_reserve_deficit", [
      { type: "address", value: reserve.underlying }
    ]))
  ]);
  const indexedSupply = unsignedInteger(scaledSupply, `${reserve.symbol} scaled supply`) * liquidityIndexRay;
  const totalSuppliedRaw = indexedSupply / RAY;
  const rateSupply = (indexedSupply + RAY / 2n) / RAY;
  const totalBorrowedRaw = unsignedInteger(debt, `${reserve.symbol} total borrowed`);
  const earningBase = totalBorrowedRaw < rateSupply ? totalBorrowedRaw : rateSupply;
  const supplierEarningsBps = basisPoints(earningBase, rateSupply);
  const unused = rateSupply - earningBase;
  const rateModelLiquidityRaw = reserveDeficitRaw === null ? null
    : unused > reserveDeficitRaw ? unused - reserveDeficitRaw : 0n;
  const utilizationBps = rateModelLiquidityRaw === null ? null
    : basisPoints(totalBorrowedRaw, totalBorrowedRaw + rateModelLiquidityRaw);

  return {
    symbol: reserve.symbol,
    underlying: reserve.underlying,
    aToken: reserve.aToken,
    debtToken: reserve.debtToken,
    decimals: reserve.decimals,
    supplyApyPercent: rayToPercent(unsignedInteger(
      structField(reserveData, "current_liquidity_rate", "currentLiquidityRate"),
      `${reserve.symbol} liquidity rate`
    )),
    borrowAprPercent: rayToPercent(unsignedInteger(
      structField(reserveData, "current_variable_borrow_rate", "currentVariableBorrowRate"),
      `${reserve.symbol} variable borrow rate`
    )),
    utilizationBps,
    supplierEarningsBps,
    ltvBps: configuration.ltvBps,
    liquidationThresholdBps: configuration.liquidationThresholdBps,
    liquidationBonusBps: configuration.liquidationBonusBps,
    supplyCapWholeTokens: configuration.supplyCapWholeTokens,
    borrowCapWholeTokens: configuration.borrowCapWholeTokens,
    totalSuppliedRaw,
    totalBorrowedRaw,
    availableCashRaw,
    reserveDeficitRaw,
    rateModelLiquidityRaw,
    liquidityIndexRay,
    variableBorrowIndexRay,
    active: configuration.active,
    frozen: configuration.frozen,
    paused: protocolPaused || configuration.paused,
    borrowingEnabled: configuration.borrowingEnabled
  };
}

export async function getMarkets(client: K2ReadClient): Promise<K2Market[]> {
  const protocolPaused = await client.read<boolean>(spec(
    client.manifest,
    client.manifest.contracts.router,
    "is_paused"
  ));
  if (typeof protocolPaused !== "boolean") {
    throw new K2ConfigError("Router is_paused did not return a boolean.");
  }
  return Promise.all(client.manifest.reserves.map((reserve) => loadMarket(client, reserve, protocolPaused)));
}

export async function getMarket(client: K2ReadClient, symbolOrAsset: string): Promise<K2Market> {
  const reserve = reserveForSymbol(client.manifest, symbolOrAsset);
  const protocolPaused = await client.read<boolean>(spec(
    client.manifest,
    client.manifest.contracts.router,
    "is_paused"
  ));
  return loadMarket(client, reserve, protocolPaused);
}
