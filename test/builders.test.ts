import { describe, expect, it } from "vitest";
import { buildBorrow, buildRepay, buildSupply } from "../src/builders.js";
import { MAINNET } from "../src/networks/mainnet.js";
import { U128_MAX } from "../src/units.js";

const caller = "GC4QMEH5CY5HAEZVC2XNTRV2XBPQWUX2WCV3ANU32HBFNCYIKWHGK7XQ";
const usdc = MAINNET.reserves.find((reserve) => reserve.symbol === "USDC")!;

describe("router invocation builders", () => {
  it("builds supply with the router signature order", () => {
    expect(buildSupply({ manifest: MAINNET, asset: "USDC", caller, amount: 123n })).toMatchObject({
      contractId: MAINNET.contracts.router,
      functionName: "supply",
      args: [
        { type: "address", value: caller },
        { type: "address", value: usdc.underlying },
        { type: "u128", value: "123" },
        { type: "address", value: caller },
        { type: "u32", value: 0 }
      ]
    });
  });

  it("builds variable-rate borrow with referral code zero", () => {
    expect(buildBorrow({ manifest: MAINNET, asset: usdc.underlying, caller, amount: 456n }).args).toEqual([
      { type: "address", value: caller },
      { type: "address", value: usdc.underlying },
      { type: "u128", value: "456" },
      { type: "u32", value: 1 },
      { type: "u32", value: 0 },
      { type: "address", value: caller }
    ]);
  });

  it("uses the u128 maximum for repay-all", () => {
    const repay = buildRepay({
      manifest: MAINNET,
      asset: "USDC",
      caller,
      amount: 1n,
      repayFullDebt: true
    });
    expect(repay.functionName).toBe("repay");
    expect(repay.args).toEqual([
      { type: "address", value: caller },
      { type: "address", value: usdc.underlying },
      { type: "u128", value: U128_MAX.toString() },
      { type: "u32", value: 1 },
      { type: "address", value: caller }
    ]);
  });
});
