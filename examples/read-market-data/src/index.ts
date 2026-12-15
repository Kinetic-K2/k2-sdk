import { K2Client, fromRawAmount } from "@kinetic-k2/sdk";

const client = K2Client.mainnet();
const markets = await client.getMarkets();

for (const market of markets) {
  console.log({
    symbol: market.symbol,
    supplyApyPercent: market.supplyApyPercent.toFixed(4),
    borrowAprPercent: market.borrowAprPercent.toFixed(4),
    utilizationPercent: market.utilizationBps === null ? null : (market.utilizationBps / 100).toFixed(2),
    supplyCapWholeTokens: market.supplyCapWholeTokens.toString(),
    borrowCapWholeTokens: market.borrowCapWholeTokens.toString(),
    tvlTokens: fromRawAmount(market.totalSuppliedRaw, market.decimals),
    availableCashTokens: market.availableCashRaw === null ? null : fromRawAmount(market.availableCashRaw, market.decimals)
  });
}
