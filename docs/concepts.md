# K2 concepts

## Reserves

A reserve is one lending market for one underlying asset. Each reserve links four contracts:

- The underlying token holds the asset that users supply or borrow.
- The aToken records supplied principal and accrued interest.
- The debt token records variable-rate debt.
- The router coordinates all user actions and risk checks.

SDK `getMarkets()` lists the reserves in its manifest. The #150 router exposes `get_reserves_list()` for on-chain enumeration. Check the deployed revision before using it.

## aTokens

A supply action mints aTokens to `on_behalf_of`. An aToken is interest-bearing. Its displayed balance increases as the reserve liquidity index increases.

K2 stores a scaled balance. The current balance follows this relation:

```text
current balance = scaled balance × current liquidity index ÷ RAY
```

A withdrawal burns the necessary aTokens. The router returns the withdrawn underlying amount. A withdrawal amount of `u128::MAX` means “withdraw all.”

## Debt tokens

A borrow action mints non-transferable variable debt tokens. The current debt follows this relation:

```text
current debt = scaled debt × current variable borrow index ÷ RAY
```

Individual balances round up to the next raw unit when the quotient has a remainder. Aggregate live debt rounds to the nearest raw unit. For direct `balance()` and `total_supply()` reads, the matching #150 debt token forwards its scaled total to the router through an authenticated callback. This avoids a circular read. See [Integration gotchas](gotchas.md#debt-token-reads) for the SDK’s indexed reads and older revisions.

Repayment first pays the selected reserve’s attributed, non-accruing principal. Only the remainder reduces live debt. A payment entirely applied to attributed principal burns no live shares. Use `u128::MAX` to request full repayment for that reserve.

## Collateral and borrowing power

A supplied reserve can be enabled as collateral. K2 uses two risk limits:

- **Loan-to-value (LTV)** sets the maximum normal borrowing power.
- **Liquidation threshold** determines how much of this reserve’s collateral value contributes to liquidation-adjusted collateral. The router compares the resulting account health factor with its configured liquidation cutoff.

Both values use basis points. For example, `8000` means 80%.

The liquidation threshold is higher than LTV. This difference gives the account a risk buffer after it borrows.

## Health factor

The health factor compares liquidation-adjusted collateral with debt. It uses WAD precision, where `1e18` means `1.0`.

Read `healthFactorStatus` from `getPosition`:

- `noDebt`: zero base-valued debt (`total_debt_base == 0`). Health is `null`. A small raw obligation can still exist.
- `saturated`: positive base-valued debt with `health_factor == u128::MAX`. Health is `null`.
- `finite`: positive base-valued debt with a finite health factor. Zero is a valid value.

Compare the router’s raw WAD `health_factor` with `get_hf_liquidation_threshold()`. The setter accepts 1.0–1.2 WAD and reads enforce a minimum of 1.0 WAD. The liquidation health check requires a value strictly below the configured threshold. At a 1.2 cutoff, 1.1 is below the boundary and 1.2 is on it.

## Rates and indices

K2 uses RAY precision (`1e27`) for rates and indices. `current_liquidity_rate` is the base supplier rate. `current_variable_borrow_rate` is the variable borrower rate. The SDK converts each rate to a percentage.

The index changes as interest accrues. Always use the current router index for portfolio reads. Stored reserve data can lag until a state-changing call updates it.

## Reward emissions

The incentives contract can add reward emissions for supply and borrow positions. A reward APY requires all of these values:

```text
reward APY = emission per year × reward-token USD price ÷ eligible-side USD value × 100
```

The v1 SDK does not include reward APY in `K2Market`. Mainnet reward funding can be zero. The SDK can still plan `claimRewards` calls, so integrations do not need a new signing design when emissions become active.
