import { describe, expect, it } from "vitest";
import { fromRawAmount, rayToPercent, RAY, toRawAmount, U128_MAX, wadToNumber, WAD } from "../src/units.js";

describe("unit conversions", () => {
  it("converts RAY rates to percent", () => {
    expect(rayToPercent(RAY / 20n)).toBe(5);
    expect(rayToPercent(0n)).toBe(0);
  });

  it("converts WAD base-currency values", () => {
    expect(wadToNumber(WAD * 3n / 2n)).toBe(1.5);
  });

  it("parses exact token amounts", () => {
    expect(toRawAmount("1.2345678", 7)).toBe(12_345_678n);
    expect(fromRawAmount(12_345_678n, 7)).toBe("1.2345678");
  });

  it("rejects excess fractional precision", () => {
    expect(() => toRawAmount("1.00000001", 7)).toThrow(/more than 7 fractional digits/);
  });

  it("round-trips the u128 maximum", () => {
    expect(toRawAmount(fromRawAmount(U128_MAX, 0), 0)).toBe(U128_MAX);
  });
});
