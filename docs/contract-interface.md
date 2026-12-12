# K2 router contract interface

This reference follows K2 contracts `da536c59` (#150). Check the deployed revision before use. Soroban clients pass arguments in the listed order. Amounts use the underlying token’s smallest units unless stated otherwise.

Router contract: `CCTUJZLYFAW7ZNQD2SXMUZIHBUUJJICYRKWLZJ6SK6TGNAWNXOJIV6J7`

## User actions

```rust
supply(
    caller: Address,
    asset: Address,
    amount: u128,
    on_behalf_of: Address,
    _referral_code: u32,
) -> Result<(), KineticRouterError>

withdraw(
    caller: Address,
    asset: Address,
    amount: u128,
    to: Address,
) -> Result<u128, KineticRouterError>

borrow(
    caller: Address,
    asset: Address,
    amount: u128,
    interest_rate_mode: u32,
    _referral_code: u32,
    on_behalf_of: Address,
) -> Result<(), KineticRouterError>

repay(
    caller: Address,
    asset: Address,
    amount: u128,
    rate_mode: u32,
    on_behalf_of: Address,
) -> Result<u128, KineticRouterError>

set_user_use_reserve_as_coll(
    caller: Address,
    asset: Address,
    use_as_collateral: bool,
) -> Result<(), KineticRouterError>
```

| Argument | Meaning |
| --- | --- |
| `caller` | The account that authorizes the action. |
| `asset` | The reserve's underlying token contract. |
| `amount` | A raw token amount. `u128::MAX` means all for withdraw or repay. |
| `on_behalf_of` | The account that receives supply credit or debt. The SDK uses `caller`. |
| `to` | The account that receives withdrawn underlying tokens. |
| `_referral_code` | Reserved for integrators. The SDK sets it to `0`. |
| `interest_rate_mode`, `rate_mode` | Set to `1`. Variable rate is the only supported mode. |
| `use_as_collateral` | Enables or disables the reserve's collateral bit. |

A supply or repay can require a token `approve` call before the router call. The SDK adds that step when the current allowance is too low.

Supply credits aTokens. To enable collateral, explicitly call `set_user_use_reserve_as_coll(user, asset, true)` through `planSetCollateral` and refresh the configuration bit. Receiving aTokens does not opt the recipient in.

## Read methods

```rust
get_user_account_data(user: Address)
    -> Result<UserAccountData, KineticRouterError>
get_reserves_list() -> Vec<Address>
get_reserve_data(asset: Address)
    -> Result<ReserveData, KineticRouterError>
get_current_reserve_data(asset: Address)
    -> Result<ReserveData, KineticRouterError>
get_current_liquidity_index(asset: Address)
    -> Result<u128, KineticRouterError>
get_current_var_borrow_idx(asset: Address)
    -> Result<u128, KineticRouterError>
get_user_configuration(user: Address) -> UserConfiguration
get_reserve_deficit(asset: Address) -> u128
get_reserve_bad_debt(asset: Address) -> u128
get_user_bad_debts(user: Address) -> Map<Address, u128>
is_paused() -> bool
get_protocol_reserves(asset: Address)
    -> Result<u128, KineticRouterError>
```

Read custody cash with `balance(aToken)` on the underlying token. `get_reserve_deficit` reports missing backing. `get_reserve_bad_debt` aggregates attributed principal across users. `get_user_bad_debts` maps underlying addresses to unpaid, non-accruing principal, including reserves with a clear borrow bit. `getPosition` returns `badDebtRaw` alongside indexed `borrowedRaw` for each manifest reserve. The router already includes attributed principal in account debt. Adding it again would double-count it.

The #150 router (`da536c59`) exposes `get_reserves_list()` to enumerate reserve addresses. Check the deployed router revision and its exported interface before relying on this view. SDK `getMarkets()` iterates the configured manifest, so its coverage depends on the manifest version. Compare the [mainnet manifest](https://app.k2lend.com/k2-mainnet-manifest.json) with the router list when checking coverage.

## `UserAccountData`

| Field | Type | Unit |
| --- | --- | --- |
| `total_collateral_base` | `u128` | Base currency, WAD (`1e18`) |
| `total_debt_base` | `u128` | Base currency, WAD |
| `available_borrows_base` | `u128` | Base currency, WAD |
| `current_liquidation_threshold` | `u128` | Basis points |
| `ltv` | `u128` | Basis points |
| `health_factor` | `u128` | WAD; interpret `u128::MAX` with `total_debt_base` |

`getPosition` returns `healthFactorStatus: "noDebt"` for zero base-valued debt (`total_debt_base == 0`) and `"saturated"` for `u128::MAX` with positive base-valued debt. Both have `healthFactor: null`. A finite value, including zero, has status `"finite"`. Small raw obligations can round down to zero during valuation. Check the selected reserve’s `borrowedRaw` and `badDebtRaw` before simulating repayment.

## `ReserveData`

| Field | Type | Unit or meaning |
| --- | --- | --- |
| `liquidity_index` | `u128` | RAY (`1e27`) |
| `variable_borrow_index` | `u128` | RAY |
| `current_liquidity_rate` | `u128` | Annualized RAY rate |
| `current_variable_borrow_rate` | `u128` | Annualized RAY rate |
| `last_update_timestamp` | `u64` | Unix seconds |
| `a_token_address` | `Address` | Interest-bearing token contract |
| `debt_token_address` | `Address` | Variable debt-token contract |
| `interest_rate_strategy_address` | `Address` | Rate strategy contract |
| `id` | `u32` | Reserve index for user bitmaps |
| `configuration` | `ReserveConfiguration` | Two `u128` bitmap words |

Use `get_current_reserve_data` for live market rates and indices. Use `get_reserve_data` when you need the stored reserve ID.

## Reserve configuration bitmap

`data_low` contains:

| Bits | Value |
| --- | --- |
| 0–13 | LTV in basis points |
| 14–27 | Liquidation threshold in basis points |
| 28–41 | Liquidation bonus in basis points |
| 42–49 | Token decimals |
| 50 | Active |
| 51 | Frozen |
| 52 | Borrowing enabled |
| 53 | Paused |
| 54 | Live backing required |
| 55 | Reserved flag |
| 56 | Flash loan enabled |
| 57–70 | Reserve factor in basis points |
| 71–102 | Minimum remaining debt configuration |
| 103–104 | Same-asset position mode (`0` disabled, `1` enabled) |

`data_high` contains the borrow cap in bits 0–63 and the supply cap in bits 64–127. Both caps use whole tokens.

`UserConfiguration.data` uses two bits per reserve ID. The low bit is “used as collateral.” The high bit is “borrowing.”

## Router errors

Router codes through 77 include unassigned slots and one reserved legacy value. The SDK labels these slots `Reserved` and returns `null` for unknown codes.

| Code | Name | Meaning |
| ---: | --- | --- |
| 1 | `InvalidAmount` | The amount is zero or invalid. |
| 2 | `AssetNotActive` | The reserve is not active. |
| 3 | `AssetFrozen` | The reserve is frozen. |
| 4 | `AssetPaused` | The reserve is paused. |
| 5 | `BorrowingNotEnabled` | Borrowing is disabled for the reserve. |
| 6 | Reserved | No router variant is assigned. |
| 7 | `InsufficientCollateral` | The account lacks collateral. |
| 8 | `HealthFactorTooLow` | The action would make health factor too low. |
| 9 | Reserved | No router variant is assigned. |
| 10 | `PriceOracleNotFound` | The reserve has no price oracle. |
| 11 | `InvalidLiquidation` | The liquidation request is invalid. |
| 12 | `LiquidationAmountTooHigh` | The liquidation amount is too high. |
| 13 | `NoDebtOfRequestedType` | The account has no matching debt. |
| 14 | `InvalidFlashLoanParams` | Flash-loan parameters are invalid. |
| 15 | `FlashLoanNotAuthorized` | The flash-loan caller is not authorized. |
| 16 | `IsolationModeViolation` | The action violates isolation-mode rules. |
| 17 | `PriceOracleInvocationFailed` | The router could not invoke the oracle. |
| 18 | `PriceOracleError` | The oracle rejected the price request. |
| 19 | `SupplyCapExceeded` | The action would exceed the supply cap. |
| 20 | `BorrowCapExceeded` | The action would exceed the borrow cap. |
| 21 | `DebtCeilingExceeded` | The action would exceed the debt ceiling. |
| 22 | `UserInIsolationMode` | The account is in isolation mode. |
| 23 | Reserved | No router variant is assigned. |
| 24 | `ReserveNotFound` | The reserve does not exist. |
| 25 | `UserNotFound` | User state does not exist. |
| 26 | `Unauthorized` | The caller is not authorized. |
| 27 | `AlreadyInitialized` | The contract is already initialized. |
| 28 | `NotInitialized` | The contract is not initialized. |
| 29 | `ReserveAlreadyInitialized` | The reserve is already initialized. |
| 30 | `FlashLoanExecutionFailed` | The receiver callback failed. |
| 31 | `FlashLoanNotRepaid` | The flash loan was not repaid. |
| 32 | `InsufficientFlashLoanLiquidity` | The reserve lacks flash-loan liquidity. |
| 33 | `ATokenMintFailed` | The aToken mint failed. |
| 34 | `DebtTokenMintFailed` | The debt-token mint failed. |
| 35 | `UnderlyingTransferFailed` | An underlying-token transfer failed. |
| 36 | `FlashLoanTransferFailed` | A flash-loan transfer failed. |
| 37 | `MathOverflow` | Checked arithmetic overflowed. |
| 38 | `Expired` | The request expired. |
| 39 | `InsufficientSwapOut` | Swap output is below the minimum. |
| 40 | `MinProfitNotMet` | Liquidation profit is below the minimum. |
| 41 | `TreasuryNotSet` | The treasury is not configured. |
| 42 | `InsufficientLiquidity` | The reserve lacks available liquidity. |
| 43 | `AMMRequired` | The action requires a swap adapter. |
| 44 | `UnauthorizedAMM` | The swap adapter is not authorized. |
| 45 | `AdapterNotInitialized` | The swap adapter is not initialized. |
| 46 | `ATokenBurnFailed` | The aToken burn failed. |
| 47 | `WASMHashNotSet` | A required WASM hash is not configured. |
| 48 | `TokenDeploymentFailed` | Token deployment failed. |
| 49 | `TokenInitializationFailed` | Token initialization failed. |
| 50 | `AddressNotWhitelisted` | The address is not permitted for the reserve. |
| 51 | `NoPendingAdmin` | No pending administrator exists. |
| 52 | `InvalidPendingAdmin` | The pending administrator is invalid. |
| 53 | `TokenCallFailed` | A token contract call failed. |
| 54 | Reserved | No router variant is assigned. |
| 55 | Reserved | No router variant is assigned. |
| 56 | `CannotDeactivateActiveReserve` | Balances or debt prevent deactivation. |
| 57 | `ArchivedInterestRateParams` | The selected rate parameters are archived. |
| 58 | `SameAssetPositionNotEnabled` | Same-asset collateral and debt are disabled. |
| 59 | `StrategyCheckpointRequired` | The strategy needs a checkpoint. |
| 60 | `StrategyHistoryUnavailable` | The required strategy history is unavailable. |
| 61 | `MaxUserReservesExceeded` | The account would exceed its reserve limit. |
| 62 | `Reserved` | Legacy router code reserved for ReentrancyDetected. |
| 63 | `RecipientIsAToken` | The recipient is the aToken contract. |
| 64 | `RecipientIsDebtToken` | The recipient is the debt token contract. |
| 65 | `RepayWouldLeaveDust` | Repayment would leave debt below the minimum. |
| 66 | `DebtTokenBurnFailed` | The debt token burn failed. |
| 67 | `MaxReservesReached` | The router reached its reserve limit. |
| 68 | `CannotDropActiveReserve` | The reserve is still active. |
| 69 | `LiquidationWouldLeaveDust` | Liquidation would leave debt below the minimum. |
| 70 | `InvalidAssetPair` | The asset pair is invalid. |
| 71 | `InvalidInterestRateMode` | The interest rate mode is unsupported. |
| 72 | `SwapCallFailed` | The swap invocation failed. |
| 73 | `InvalidSwapParams` | The swap parameters are invalid. |
| 74 | `BorrowWouldLeaveDust` | Borrowing would leave debt below the minimum. |
| 75 | `Reserved` | No KineticRouterError variant is assigned to this code. |
| 76 | `DexFactoryLookupFailed` | The exchange factory lookup failed. |
| 77 | `SwapFeeExceedsOutput` | The swap fee exceeds the output. |

`decodeContractError(error)` defaults to the router. Use `decodeContractError(error, "oracle")` for oracle failures: 21 means `SourceCallFailed` and 22 means `RatioPolicyViolation`. Direct SDK reads and simulations use the manifest oracle address. For nested calls, identify the failing contract from diagnostics before decoding its code.

## Events

| Event | Fields |
| --- | --- |
| `SupplyEvent` | `reserve`, `user`, `on_behalf_of`, `amount`, `referral_code` |
| `WithdrawEvent` | `reserve`, `user`, `to`, `amount` |
| `BorrowEvent` | `reserve`, `user`, `on_behalf_of`, `amount`, `borrow_rate_mode`, `borrow_rate`, `referral_code` |
| `RepayEvent` | `reserve`, `user`, `repayer`, `amount`, `use_a_tokens` |
| `LiquidationCallEvent` | `collateral_asset`, `debt_asset`, `user`, `debt_to_cover`, `liquidated_collateral_amount`, `liquidator`, `receive_a_token`, `protocol_fee`, `liquidator_collateral` |
| `(coll, user, asset)` | Boolean collateral state |
| SEP-41 aToken and debt-token receipts | `{amount, scaled_amount}`: underlying units and scaled shares |
| `(swap_coll, event)` | `user`, `from_asset`, `to_asset`, `amount_swapped`, `amount_supplied`, `protocol_fee` |
| `(rates, asset)` | Tuple: liquidity rate, variable borrow rate, liquidity index, variable borrow index |
| `(deficit, bad_debt)` | Tuple: user, collateral asset, debt asset, unpaid principal, remaining reserve deficit |
| `(deficit, debt_paid)` | Tuple: user, asset, principal paid, remaining reserve deficit |

Rates and indices use RAY. Use the emitter and topics to select the payload. Reconcile principal and reserve deficit independently with their getters.

## Advanced interfaces

The v1 SDK does not build these calls. Generate Stellar bindings or build raw Soroban calls when your integration requires them.

### Direct liquidation

```rust
liquidation_call(
    liquidator: Address,
    collateral_asset: Address,
    debt_asset: Address,
    user: Address,
    debt_to_cover: u128,
    _receive_a_token: bool,
) -> Result<LiquidationSettlement, KineticRouterError>
```

`LiquidationSettlement` contains four `u128` values: `debt_to_cover` (raw debt paid), `debt_value_base` (quota charge in WAD), `collateral_amount` (raw collateral including fees) and `bonus_amount` (nonnegative excess collateral value in WAD).

The liquidator repays debt and receives collateral in one call. The target account must be below the configured liquidation health factor. The router enforces close-factor, price, liquidity, and reserve-access checks.

### Two-step liquidation

```rust
prepare_liquidation(
    liquidator: Address,
    user: Address,
    debt_asset: Address,
    collateral_asset: Address,
    debt_to_cover: u128,
    min_swap_out: u128,
    swap_handler: Option<Address>,
) -> Result<LiquidationAuthorization, KineticRouterError>

execute_liquidation(
    liquidator: Address,
    user: Address,
    debt_asset: Address,
    collateral_asset: Address,
    deadline: u64,
) -> Result<(), KineticRouterError>
```

The first call performs expensive checks and stores a short-lived authorization. The second call uses that authorization, checks current prices and account risk again, swaps seized collateral when necessary, and repays the debt. The liquidator and all asset arguments must match both calls.

### Flash loans

```rust
flash_loan(
    initiator: Address,
    receiver: Address,
    assets: Vec<Address>,
    amounts: Vec<u128>,
    params: Bytes,
) -> Result<(), KineticRouterError>
```

The receiver contract must implement `execute_operation`. It must return the assets and premiums during the same transaction. The initiator authorizes the call.

### Collateral swap

```rust
swap_collateral(
    caller: Address,
    from_asset: Address,
    to_asset: Address,
    amount: u128,
    min_amount_out: u128,
    swap_handler: Option<Address>,
) -> Result<u128, KineticRouterError>
```

This call burns supplied aTokens for the source reserve, swaps the underlying asset, and supplies the target asset. It does not swap a wallet's free token balance. The router enforces the minimum output and the account's post-swap risk state.
