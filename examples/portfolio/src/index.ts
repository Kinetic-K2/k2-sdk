import { K2Client, fromRawAmount } from "@kinetic-k2/sdk";

const account = process.argv[2];
if (!account) {
  throw new Error("Usage: pnpm start G...");
}

const client = K2Client.mainnet({ sourceAccount: account });
const position = await client.getPosition(account);
console.log("Account data", position.accountData);

let hasPosition = false;
for (const reserve of position.reserves) {
  const decimals = client.manifest.reserves.find((item) => item.symbol === reserve.symbol)!.decimals;
  hasPosition ||= reserve.suppliedRaw > 0n || reserve.borrowedRaw > 0n;
  console.log({
    symbol: reserve.symbol,
    supplied: fromRawAmount(reserve.suppliedRaw, decimals),
    borrowed: fromRawAmount(reserve.borrowedRaw, decimals),
    collateralEnabled: reserve.collateralEnabled
  });
}

if (!hasPosition) {
  console.log("No K2 position. All balances are zero and there is no debt.");
}
