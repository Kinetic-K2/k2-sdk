import { describe, expect, it } from "vitest";
import { decodeReserveConfiguration } from "../src/market.js";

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
