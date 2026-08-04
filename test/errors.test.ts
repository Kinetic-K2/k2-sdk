import { describe, expect, it } from "vitest";
import { decodeContractError, KINETIC_ERRORS } from "../src/errors.js";

describe("contract errors", () => {
  it("represents every code from 1 through 58", () => {
    expect(Object.keys(KINETIC_ERRORS).map(Number)).toEqual(Array.from({ length: 58 }, (_, index) => index + 1));
  });

  it("decodes a captured simulation error", () => {
    const fixture = "HostError: Error(Contract, #7) Event log diagnostic";
    expect(decodeContractError(fixture)).toEqual({
      code: 7,
      name: "InsufficientCollateral",
      meaning: "The account does not have enough collateral."
    });
  });

  it("returns null for an unrelated error", () => {
    expect(decodeContractError(new Error("connection reset"))).toBeNull();
  });
});
