# K2 concepts

## Reserves

A reserve is one lending market for one underlying asset. Each reserve links four contracts:

- The underlying token holds the asset that users supply or borrow.
- The aToken records supplied principal and accrued interest.
- The debt token records variable-rate debt.
- The router coordinates all user actions and risk checks.

The public manifest is the reserve directory. The deployed router does not expose reserve enumeration.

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

Do not call the debt token `balance()` or `total_supply()` views. Those views can enter a prohibited cross-contract call path. Use the two-step read in the SDK. See [Integration gotchas](gotchas.md#debt-token-reads).

A repayment burns debt tokens. A repayment amount of `u128::MAX` means “repay all available debt.”

## Collateral and borrowing power

A supplied reserve can be enabled as collateral. K2 uses two risk limits:

- **Loan-to-value (LTV)** sets the maximum normal borrowing power.
- **Liquidation threshold** sets the collateral value at which liquidation starts.

Both values use basis points. For example, `8000` means 80%.

The liquidation threshold is higher than LTV. This difference gives the account a risk buffer after it borrows.

## Health factor

The health factor compares liquidation-adjusted collateral with debt. It uses WAD precision, where `1e18` means `1.0`.

- A health factor above `1.0` is above the liquidation boundary.
- A health factor below `1.0` is eligible for liquidation.
- A withdrawal or borrow can reduce the health factor.
- An account with no debt has no finite health factor. The SDK returns `null` for this state.

The router can represent the no-debt state with `u128::MAX`. The SDK also checks total debt, because it is the direct state invariant.

## Rates and indices

K2 uses RAY precision (`1e27`) for rates and indices. `current_liquidity_rate` is the base supplier rate. `current_variable_borrow_rate` is the variable borrower rate. The SDK converts each rate to a percentage.

The index changes as interest accrues. Always use the current router index for portfolio reads. Stored reserve data can lag until a state-changing call updates it.

## Reward emissions

The incentives contract can add reward emissions for supply and borrow positions. A reward APY requires all of these values:

```text
reward APY = emission per year × reward-token USD price ÷ eligible-side USD value × 100
```

The v1 SDK does not include reward APY in `K2Market`. Current mainnet reward funding is zero. The SDK can still plan `claimRewards` calls, so integrations do not need a new signing design when emissions become active.
