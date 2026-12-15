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
| Oracle price | `1e14` on mainnet | `250000000000000` means 2.5 base-currency units |

The oracle contract exposes its price precision. Current mainnet uses 14 decimals. Read the oracle configuration if you build direct oracle clients.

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

## Custody and rate calculations

`availableCashRaw` is the underlying balance held at the aToken. `reserveDeficitRaw` comes from `get_reserve_deficit(asset)`. With cash 80, deficit 10, supply 120 and indexed debt 50, custody cash stays 80. `rateModelLiquidityRaw` is `max(supply − debt − deficit, 0)` = 60. `utilizationBps` is debt divided by debt plus rate liquidity (4,545 bps). `supplierEarningsBps` uses `min(debt, supply) / supply` (4,167 bps). A zero denominator gives zero. Both ratios round to the nearest basis point.

The SDK floors scaled supply times the current index divided by RAY for nominal `totalSuppliedRaw`. Rate calculations round that product to the nearest raw unit. Collateral valuation can reflect a deficit. In a live shortfall, a maximum withdrawal can pay only the user’s pro rata share of cash. Simulate the exact withdrawal before quoting a payout.

Missing cash, deficit or user principal observations yield `null`. Missing deficit also leaves rate liquidity and utilization unknown. An observed empty `get_user_bad_debts(user)` map means zero attributed principal. `badDebtRaw` and indexed live `borrowedRaw` use each reserve’s token scale.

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

Check `healthFactorStatus` before displaying health. `noDebt` means zero base-valued debt (`total_debt_base == 0`). A positive raw balance worth less than one base unit can floor to zero. With positive base-valued debt, `u128::MAX` means `saturated`. Both statuses return a null numeric health factor. Preserve a finite health factor of zero.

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
