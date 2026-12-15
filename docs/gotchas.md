# Integration gotchas

## Debt-token reads

With matching #150 contracts, `debtToken.balance()` and `debtToken.total_supply()` forward the scaled total through an authenticated callback so the router can calculate the index without calling back into the active token. Older revisions that read the token again during index calculation can trigger Soroban’s re-entry rejection.

Individual live balances round up, while aggregate live debt rounds to the nearest raw unit. Summing individual balances can therefore differ from the aggregate.

Use this two-step sequence for one account:

1. Call `router.get_current_var_borrow_idx(asset)`.
2. Call `debtToken.balance_of_with_index(user, index)`.

Use this sequence for aggregate live debt:

1. Call `router.get_current_var_borrow_idx(asset)`.
2. Call `debtToken.total_supply_with_index(index)`.

`getPosition` uses the account sequence. `getMarkets` takes the current variable borrow index from `get_current_reserve_data` for the aggregate read.

For repayment, also read `badDebtRaw`. The router pays attributed principal first. A payment that only covers attributed principal burns no live shares.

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
