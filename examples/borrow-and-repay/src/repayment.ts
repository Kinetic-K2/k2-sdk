import type { K2Position } from "@kinetic-k2/sdk";

export function repaymentDebtRaw(position: K2Position, asset: string): bigint | "unknown" {
  const reserve = position.reserves.find(({ symbol }) => symbol === asset);
  if (reserve?.borrowedRaw == null || reserve.badDebtRaw == null) return "unknown";
  return reserve.borrowedRaw + reserve.badDebtRaw;
}

export async function simulateRepayment(
  readPosition: () => Promise<K2Position>,
  asset: string,
  simulate: () => Promise<void>
): Promise<void> {
  const position = await readPosition().catch((error: unknown) => {
    console.warn("Position read failed:", error);
    return null;
  });
  if (position) console.log("Current position", position.accountData);
  console.log(`${asset} debt (raw units):`, position ? repaymentDebtRaw(position, asset) : "unknown");
  await simulate();
}
