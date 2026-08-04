import { describe, expect, it } from "vitest";
import { buildTokenName } from "../src/builders.js";
import { MAINNET } from "../src/networks/mainnet.js";
import { classicAssetFromTokenName } from "../src/plans.js";

const usdcIssuer = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const usdc = MAINNET.reserves.find((reserve) => reserve.symbol === "USDC")!;

describe("classic asset token names", () => {
  it("parses a Stellar Asset Contract name", () => {
    expect(classicAssetFromTokenName(`USDC:${usdcIssuer}`)).toEqual({
      code: "USDC",
      issuer: usdcIssuer
    });
  });

  it("does not parse the native asset name", () => {
    expect(classicAssetFromTokenName("native")).toBeNull();
  });

  it("does not parse a contract-native token name", () => {
    expect(classicAssetFromTokenName("Solv BTC")).toBeNull();
  });

  it("rejects an invalid issuer", () => {
    expect(classicAssetFromTokenName("USDC:BADISSUER")).toBeNull();
  });
});

describe("token metadata builders", () => {
  it("builds a token name read", () => {
    expect(buildTokenName(MAINNET, "USDC")).toMatchObject({
      contractId: usdc.underlying,
      functionName: "name",
      args: []
    });
  });
});
