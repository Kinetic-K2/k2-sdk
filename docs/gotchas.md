# Integration gotchas

## Debt-token reads

Never call `debtToken.balance()` or `debtToken.total_supply()` for a live value.

Those methods can call the router for a current borrow index. The router can then read the same debt token while the first debt-token call is active. Soroban rejects this re-entry.

Use this two-step sequence for one account:

1. Call `router.get_current_var_borrow_idx(asset)`.
2. Call `debtToken.balance_of_with_index(user, index)`.

Use this sequence for total debt:

1. Call `router.get_current_var_borrow_idx(asset)`.
2. Call `debtToken.total_supply_with_index(index)`.

`getPosition` and `getMarkets` use these sequences.

## Caps use whole tokens

`borrow_cap` and `supply_cap` do not use token decimals. A cap value of `100000` means 100,000 whole tokens.

Multiply the cap by `10 ** decimals` only when you compare it with a raw token amount.

## Pause and reserve flags

Check the global `is_paused()` result and the reserve bitmap:

- `active = false` disables the reserve.
- `frozen = true` blocks new supply and borrow positions.
- `paused = true` activates the reserve emergency gate.
- `borrowing_enabled = false` blocks borrowing.

`K2Market` exposes these values. Refresh them before you show a transaction confirmation screen. Do not rely on a cached application configuration.

## Oracle staleness

A transaction can fail when the router rejects a stale price. The router commonly reports `PriceOracleError` with code 18.

Do not bypass this check. Refresh market data and ask the user to retry after the oracle updates.

## Health factor changes

A withdrawal or borrow can reduce health factor. A collateral-disable action can do the same.

Read `getPosition(account)` before review. Simulate the exact plan before signing. Read the position again after confirmation. Never calculate an authorization from an earlier health factor.

## Read through simulation

Soroban `simulateTransaction` is the contract read path. Build a read-only contract invocation and convert the simulated return `ScVal` to its native value.

You do not need `getLedgerEntries` for router or token view functions. You do not need a wallet signature for simulation.

## RPC rate limits

Public RPC endpoints can return HTTP 429 or temporary gateway errors. Reuse one `K2Client` instance. The SDK spaces read simulations, retries transient failures, and tries the next configured RPC URL.

Do not start one new client for every table cell. Do not add an immediate outer retry loop around SDK calls. Both patterns increase the request burst.
