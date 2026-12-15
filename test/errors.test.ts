import { describe, expect, it, vi } from "vitest";
import { rpc } from "@stellar/stellar-sdk";
import { K2Client } from "../src/client.js";
import { decodeContractError } from "../src/errors.js";

describe("contract errors", () => {
  it.each([
    [59, "StrategyCheckpointRequired"], [60, "StrategyHistoryUnavailable"], [61, "MaxUserReservesExceeded"],
    [63, "RecipientIsAToken"], [64, "RecipientIsDebtToken"], [65, "RepayWouldLeaveDust"],
    [66, "DebtTokenBurnFailed"], [67, "MaxReservesReached"], [68, "CannotDropActiveReserve"],
    [69, "LiquidationWouldLeaveDust"], [70, "InvalidAssetPair"], [71, "InvalidInterestRateMode"],
    [72, "SwapCallFailed"], [73, "InvalidSwapParams"], [74, "BorrowWouldLeaveDust"],
    [76, "DexFactoryLookupFailed"], [77, "SwapFeeExceedsOutput"]
  ])("decodes router code %i", (code, name) => {
    expect(decodeContractError(`Error(Contract, #${code})`)).toMatchObject({ code, name });
  });

  it.each([6, 9, 23, 54, 55, 62, 75])("marks router code %i reserved", (code) => {
    expect(decodeContractError(`ContractError(${code})`)).toMatchObject({ code, name: "Reserved" });
  });

  it.each([
    [3, "InvalidPriceSource", "AssetFrozen"], [4, "PriceTooOld", "AssetPaused"],
    [9, "OracleQueryFailed", "Reserved"], [19, "InvalidPrice", "SupplyCapExceeded"],
    [20, "InvalidConfig", "BorrowCapExceeded"], [21, "SourceCallFailed", "DebtCeilingExceeded"],
    [22, "RatioPolicyViolation", "UserInIsolationMode"]
  ])("decodes %i in the selected contract", (code, oracle, router) => {
    const error = `Error(Contract, #${code})`;
    expect(decodeContractError(error, "oracle")?.name).toBe(oracle);
    expect(decodeContractError(error)?.name).toBe(router);
  });

  it("leaves unknown codes undecoded", () => {
    expect(decodeContractError("ContractError(78)")).toBeNull();
    expect(decodeContractError("ContractError(16)", "oracle")).toBeNull();
    expect(decodeContractError("ContractError(77)", "oracle")).toBeNull();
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

it("uses the manifest oracle only for direct oracle reads", async () => {
  const client = K2Client.mainnet({ rpcUrls: ["https://offline.invalid"] });
  const { contracts, networkPassphrase } = client.manifest;
  const entry = vi.spyOn(rpc.Server.prototype, "getLedgerEntry").mockResolvedValue({
    val: { account: () => ({ seqNum: () => 1n }) }
  } as unknown as Awaited<ReturnType<rpc.Server["getLedgerEntry"]>>);
  const simulation = vi.spyOn(rpc.Server.prototype, "simulateTransaction").mockRejectedValue(new Error("Error(Contract, #21)"));
  try {
    for (const [contractId, name] of [[contracts.oracle, "SourceCallFailed"], [contracts.router, "DebtCeilingExceeded"]] as const) {
      await expect(client.read({ contractId, networkPassphrase, functionName: "price", args: [] }))
        .rejects.toMatchObject({ contractError: { code: 21, name } });
    }
  } finally {
    simulation.mockRestore();
    entry.mockRestore();
  }
});
