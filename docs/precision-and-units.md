# Precision and units

K2 uses integer arithmetic on-chain. Do not use JavaScript floating-point numbers for transaction amounts.

## Unit table

| Value | Scale | Example |
| --- | ---: | --- |
| RAY rate or index | `1e27` | `5e25` means 5% |
| WAD base-currency value | `1e18` | `125e18` means 125 base-currency units |
| Basis points | `10000` | `8500` means 85% |
| USDC, XLM, PYUSD raw amount | `1e7` | `12500000` means 1.25 tokens |
| SolvBTC raw amount | `1e8` | `125000000` means 1.25 tokens |
| Reserve cap | Whole tokens | `100000` means 100,000 tokens |
| Oracle price | `10^decimals`, read from the oracle | with 14 decimals, `250000000000000` means 2.5 base-currency units |

The oracle contract exposes its price precision. Read the oracle's `decimals` at runtime if you build direct oracle clients. Do not hardcode a decimal count; it is contract configuration and can change with an oracle upgrade.

## Token amounts

Use `toRawAmount` for user-entered decimal strings:

```ts
import { fromRawAmount, toRawAmount } from "@kinetic-k2/sdk";

const raw = toRawAmount("1.2345678", 7);
console.log(raw === 12_345_678n);
console.log(fromRawAmount(raw, 7));
```

Wrong:

```ts
const raw = BigInt(1.2345678 * 10 ** 7);
```

Floating-point multiplication can round before `BigInt` sees the value.

Right:

```ts
import { toRawAmount } from "@kinetic-k2/sdk";

const raw = toRawAmount("1.2345678", 7);
```

The parser rejects more fractional digits than the token supports. Do not round a financial amount without explicit user approval.

## RAY rates

Wrong:

```ts
const percent = Number(rateRay) / 1e18;
```

A rate uses RAY, not WAD. The result is one billion times too large.

Right:

```ts
import { rayToPercent } from "@kinetic-k2/sdk";

const percent = rayToPercent(rateRay);
```

`rayToPercent` returns a JavaScript number for display. Keep the original `bigint` for calculations that affect a transaction.

## WAD account values

`get_user_account_data` returns collateral, debt, and available borrow values in WAD base-currency units.

Wrong:

```ts
const debtUsd = Number(totalDebtBase) / 1e7;
```

Right:

```ts
import { wadToNumber } from "@kinetic-k2/sdk";

const debtUsd = wadToNumber(totalDebtBase);
```

The SDK applies this conversion in `getPosition`.

## Basis points

Do not divide a basis-point value by 10000 when you display a percentage. Divide by 100.

```ts
const percentage = liquidationThresholdBps / 100;
```

Use 10000 only in ratio calculations.

## Whole-token caps

Reserve cap bitmap values use whole tokens. They do not use the reserve's decimal scale.

Wrong:

```ts
const capTokens = Number(supplyCapWholeTokens) / 10 ** decimals;
```

Right:

```ts
const capTokens = supplyCapWholeTokens;
const capRaw = supplyCapWholeTokens * 10n ** BigInt(decimals);
```

Compare `capRaw` with raw token totals. Display `capTokens` directly.

## Maximum amount sentinel

`U128_MAX` means “all” for router withdraw and repay calls:

```ts
import { U128_MAX } from "@kinetic-k2/sdk";

console.log(U128_MAX === (1n << 128n) - 1n);
```

Do not send `U128_MAX` to token `approve`. Token approval amounts use signed `i128`. The SDK approves the actual required amount or current wallet balance.
