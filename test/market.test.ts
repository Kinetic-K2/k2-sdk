import { describe, expect, it, vi } from "vitest";
import { repaymentDebtRaw, simulateRepayment } from "../examples/borrow-and-repay/src/repayment.js";
import { type SorobanInvokeSpec } from "../src/builders.js";
import { decodeReserveConfiguration, getMarket, type K2ReadClient } from "../src/market.js";
import { MAINNET } from "../src/networks/mainnet.js";
import { getPosition } from "../src/position.js";
import { RAY, U128_MAX, WAD } from "../src/units.js";

describe("reserve configuration bitmap", () => {
  it("decodes the USDC mainnet parameters", () => {
    const dataLow =
      8000n |
      (8500n << 14n) |
      (500n << 28n) |
      (7n << 42n) |
      (1n << 50n) |
      (1n << 52n) |
      (1000n << 57n);
    const dataHigh = 100_000n | (10_000_000n << 64n);

    expect(decodeReserveConfiguration({ data_low: dataLow, data_high: dataHigh })).toMatchObject({
      ltvBps: 8000,
      liquidationThresholdBps: 8500,
      liquidationBonusBps: 500,
      decimals: 7,
      active: true,
      frozen: false,
      paused: false,
      borrowingEnabled: true,
      reserveFactorBps: 1000,
      borrowCapWholeTokens: 100_000n,
      supplyCapWholeTokens: 10_000_000n
    });
  });
});

const reserve = MAINNET.reserves[0]!;
const manifest = { ...MAINNET, reserves: [reserve] };
const user = MAINNET.contracts.treasury;

function reader(overrides: Record<string, unknown> = {}): K2ReadClient {
  const values: Record<string, unknown> = {
    is_paused: false,
    get_current_reserve_data: {
      configuration: { data_low: 7n << 42n, data_high: 0n },
      liquidity_index: overrides.liquidityIndex ?? RAY,
      variable_borrow_index: RAY,
      current_liquidity_rate: 0n,
      current_variable_borrow_rate: 0n
    },
    scaled_total_supply: 120n,
    total_supply_with_index: 50n,
    get_reserve_deficit: 10n,
    get_reserve_data: { id: 0 },
    get_current_var_borrow_idx: RAY,
    get_user_configuration: { data: 0n },
    get_user_bad_debts: {},
    balance_of_with_index: 0n,
    ...overrides
  };
  return {
    manifest,
    async read<T>(request: SorobanInvokeSpec): Promise<T> {
      const { contractId, functionName, args } = request;
      if (functionName === "balance") {
        if (contractId === reserve.aToken && args[0]?.value === user) return 0n as T;
        if (contractId !== reserve.underlying || args[0]?.value !== reserve.aToken) throw new Error("Unexpected holder");
        return ("cash" in overrides ? overrides.cash : 80n) as T;
      }
      if (functionName === "get_user_bad_debts" || functionName === "get_reserve_deficit") {
        const address = functionName === "get_user_bad_debts" ? user : reserve.underlying;
        if (contractId !== manifest.contracts.router || args[0]?.value !== address) throw new Error("Unexpected getter");
      }
      if (!(functionName in values)) throw new Error(functionName);
      const result = values[functionName];
      if (result instanceof Error) throw result;
      return result as T;
    }
  };
}

describe("reserve accounting", () => {
  it("separates custody, rate liquidity and supplier earnings", async () => {
    expect(await getMarket(reader(), reserve.symbol)).toMatchObject({
      totalSuppliedRaw: 120n, totalBorrowedRaw: 50n, availableCashRaw: 80n, reserveDeficitRaw: 10n,
      rateModelLiquidityRaw: 60n, utilizationBps: 4545, supplierEarningsBps: 4167
    });
  });

  it("keeps missing observations independent", async () => {
    expect(await getMarket(reader({ cash: undefined }), reserve.symbol)).toMatchObject({
      availableCashRaw: null, rateModelLiquidityRaw: 60n
    });
    expect(await getMarket(reader({ get_reserve_deficit: new Error("unavailable") }), reserve.symbol)).toMatchObject({
      availableCashRaw: 80n, reserveDeficitRaw: null, rateModelLiquidityRaw: null, utilizationBps: null, supplierEarningsBps: 4167
    });
  });

  it.each([[40n, 10000], [0n, 0]] as const)("caps earnings with supply %s", async (supply, earnings) => {
    expect(await getMarket(reader({ scaled_total_supply: supply, cash: 0n }), reserve.symbol)).toMatchObject({
      availableCashRaw: 0n, rateModelLiquidityRaw: 0n, utilizationBps: 10000, supplierEarningsBps: earnings
    });
  });
});

const account = {
  total_collateral_base: 0n, total_debt_base: WAD, available_borrows_base: 0n,
  ltv: 0n, current_liquidation_threshold: 0n, health_factor: 0n
};

describe("account debt", () => {
  it("continues to repayment simulation with unknown debt after a live balance failure", async () => {
    const failure = new Error("live balance unavailable");
    const client = reader({ get_user_account_data: account, balance_of_with_index: failure });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const simulate = vi.fn(async () => {
      expect(log).toHaveBeenCalledWith(`${reserve.symbol} debt (raw units):`, "unknown");
    });
    try {
      await simulateRepayment(() => getPosition(client, user), reserve.symbol, simulate);
      expect(warn).toHaveBeenCalledWith("Position read failed:", failure);
      expect(simulate).toHaveBeenCalledOnce();
    } finally {
      warn.mockRestore();
      log.mockRestore();
    }
  });

  it("reports raw repayment debt even when valuation floors to zero base units", async () => {
    const position = await getPosition(reader({
      get_user_account_data: { ...account, total_debt_base: 0n, health_factor: U128_MAX },
      balance_of_with_index: 1n
    }), user);
    expect(position.accountData.totalDebtUsd).toBe(0);
    expect(repaymentDebtRaw(position, reserve.symbol)).toBe(1n);
    expect(repaymentDebtRaw(position, "unlisted")).toBe("unknown");
  });

  it("reports unknown repayment debt when the principal read fails", async () => {
    const position = await getPosition(reader({
      get_user_account_data: { ...account, total_debt_base: 0n, health_factor: U128_MAX },
      get_user_bad_debts: new Error("unavailable")
    }), user);
    expect(repaymentDebtRaw(position, reserve.symbol)).toBe("unknown");
  });

  it("retains unpaid principal with no live shares or borrow bit", async () => {
    const position = await getPosition(reader({
      get_user_account_data: account, get_user_bad_debts: { [reserve.underlying]: 12n }
    }), user);
    expect(position.reserves[0]).toMatchObject({ borrowedRaw: 0n, badDebtRaw: 12n });
    expect(repaymentDebtRaw(position, reserve.symbol)).toBe(12n);
    expect(position.accountData).toMatchObject({ totalDebtUsd: 1, healthFactor: 0, healthFactorStatus: "finite" });
  });

  it("distinguishes positive-debt saturation from zero debt", async () => {
    const saturated = await getPosition(reader({
      get_user_account_data: { ...account, health_factor: U128_MAX }, balance_of_with_index: 8n
    }), user);
    expect(saturated.accountData).toMatchObject({ healthFactor: null, healthFactorStatus: "saturated" });
    expect(saturated.reserves[0]).toMatchObject({ borrowedRaw: 8n, badDebtRaw: 0n });
    const empty = await getPosition(reader({
      get_user_account_data: { ...account, total_debt_base: 0n, health_factor: U128_MAX },
      get_user_bad_debts: new Error("unavailable")
    }), user);
    expect(empty.accountData).toMatchObject({ healthFactor: null, healthFactorStatus: "noDebt" });
    expect(empty.reserves[0]?.badDebtRaw).toBeNull();
  });
});

it("rounds rate supply separately from nominal claims", async () => {
  const client = reader({ scaled_total_supply: 3n, liquidityIndex: 3n * RAY / 2n, total_supply_with_index: 2n, get_reserve_deficit: 1n });
  expect(await getMarket(client, reserve.symbol)).toMatchObject({
    totalSuppliedRaw: 4n, rateModelLiquidityRaw: 2n, utilizationBps: 5000, supplierEarningsBps: 4000
  });
});

it.each([null, undefined])("keeps an unreadable principal unknown (%s)", async (value) => {
  const client = reader({ get_user_account_data: account, get_user_bad_debts: { [reserve.underlying]: value } });
  expect((await getPosition(client, user)).reserves[0]?.badDebtRaw).toBeNull();
});

it("rejects non-map observations", async () => {
  const client = reader({ get_user_account_data: account, get_user_bad_debts: new Uint8Array() });
  await expect(getPosition(client, user)).rejects.toThrow("Invalid user bad debt map");
});
