# K2 integration guide

The SDK targets K2 mainnet. Read operations need a funded public Stellar account as the simulation source. The default client includes a public source account. A transaction plan always uses the connected user's account.

Install from GitHub:

```bash
npm install github:Kinetic-K2/k2-sdk @stellar/stellar-sdk
```

While this repository is private, install over SSH with a granted key:

```bash
npm install git+ssh://git@github.com/Kinetic-K2/k2-sdk.git @stellar/stellar-sdk
```

pnpm blocks the build script of git-installed dependencies by default. Add this to the consuming project's `pnpm-workspace.yaml` before `pnpm install`:

```yaml
onlyBuiltDependencies:
  - "@kinetic-k2/sdk"
```

## Read yield and liquidity

```ts
import { K2Client, fromRawAmount } from "@kinetic-k2/sdk";

const client = K2Client.mainnet();
const markets = await client.getMarkets();

for (const market of markets) {
  console.log({
    symbol: market.symbol,
    supplyApyPercent: market.supplyApyPercent,
    borrowAprPercent: market.borrowAprPercent,
    utilizationPercent: market.utilizationBps === null ? null : market.utilizationBps / 100,
    availableCash: market.availableCashRaw === null ? null : fromRawAmount(market.availableCashRaw, market.decimals),
  });
}
```

`getMarkets()` reads the current reserve data, aToken supply, and debt-token supply. It does not use stored rate values from the manifest.

## Transaction model

A K2 transaction has three stages:

1. Call a `plan*` method. The SDK reads balances, allowances, and required network state.
2. Optionally call `simulatePlan`. Simulation does not require a signature.
3. Call `execute` with a wallet-backed `K2Signer`.

A plan can contain more than one transaction. Supply and repay plans add an `approve` step when the token allowance is too low. `execute` confirms each step before it starts the next step.

If a plan starts with `approve`, the later router call depends on state that does not exist yet. A simulation-only run can confirm the approval step and then report a router-call failure. Execute the approval before you require a successful simulation of the router call.

## Deposit and earn

```ts
import { K2Client, type K2Signer } from "@kinetic-k2/sdk";

const account = "G...";
const client = K2Client.mainnet();
const signer: K2Signer = async (unsignedXdr, context) => {
  return myWalletSignTransaction(unsignedXdr, context);
};

const plan = await client.planSupply({
  account,
  asset: "USDC",
  amount: "25.00",
});

console.log(plan.steps.map((step) => step.kind));
const preview = await client.simulatePlan(plan, account);
if (preview.failed) {
  console.warn(preview.failed.error);
}

const result = await client.execute(plan, signer, account);
if (result.failed) {
  throw result.failed.error;
}

async function myWalletSignTransaction(
  unsignedXdr: string,
  context: { networkPassphrase: string; address: string },
): Promise<string> {
  void context;
  throw new Error(`Connect your wallet signer for ${unsignedXdr.length} bytes of XDR.`);
}
```

Replace `myWalletSignTransaction` with a real wallet adapter. See [Wallet signing](wallet-signing.md).

Use `amount: "max"` to supply the full wallet token balance. The plan rejects a zero balance.

## Withdraw

```ts
import { K2Client, type K2Signer } from "@kinetic-k2/sdk";

declare const signer: K2Signer;
const account = "G...";
const client = K2Client.mainnet();
const plan = await client.planWithdraw({
  account,
  asset: "USDC",
  amount: "max",
});
const result = await client.execute(plan, signer, account);

if (result.failed) {
  throw result.failed.error;
}
```

`"max"` sends `u128::MAX`. The router calculates the exact current aToken balance. A partial withdrawal uses a decimal string such as `"10.5"`.

A withdrawal can reduce health factor. Show the simulation result before the wallet approval screen. Refresh `getPosition(account)` after confirmation.

## Borrow

```ts
import { K2Client, type K2Signer } from "@kinetic-k2/sdk";

declare const signer: K2Signer;
const account = "G...";
const client = K2Client.mainnet();
const plan = await client.planBorrow({
  account,
  asset: "USDC",
  amount: "20",
});

if (plan.requiresTrustline) {
  console.log("Create the USDC trustline in the wallet before borrowing.");
} else {
  const result = await client.execute(plan, signer, account);
  if (result.failed) {
    throw result.failed.error;
  }
}
```

USDC and PYUSD are classic Stellar assets. Their Soroban token contracts deliver borrowed tokens through the account trustline. The SDK reports `requiresTrustline`, but it does not build a `changeTrust` transaction. Your wallet owns that user experience.

XLM and contract-only assets do not need a classic trustline. Variable rate mode `1` is the only borrow mode.

## Repay

```ts
import { K2Client, type K2Signer } from "@kinetic-k2/sdk";

declare const signer: K2Signer;
const account = "G...";
const client = K2Client.mainnet();
const plan = await client.planRepay({
  account,
  asset: "USDC",
  amount: "max",
});
const result = await client.execute(plan, signer, account);

if (result.failed) {
  throw result.failed.error;
}
```

`"max"` sends `u128::MAX` to the router. The approval step uses the current wallet balance, not `u128::MAX`. This prevents an invalid signed-128 token approval.

Interest can accrue between planning and confirmation. Use `"max"` when the user selects “repay all.”

## Collateral preference

```ts
import { K2Client, type K2Signer } from "@kinetic-k2/sdk";

declare const signer: K2Signer;
const account = "G...";
const client = K2Client.mainnet();
const plan = await client.planSetCollateral({
  account,
  asset: "XLM",
  enabled: false,
});
const result = await client.execute(plan, signer, account);

if (result.failed) {
  throw result.failed.error;
}
```

Disabling collateral can make an account unsafe. The router rejects an unsafe change.

## Positions and health factor

```ts
import { K2Client, fromRawAmount } from "@kinetic-k2/sdk";

const account = "G...";
const client = K2Client.mainnet();
const position = await client.getPosition(account);

console.log(position.accountData);
for (const reserve of position.reserves) {
  const decimals = client.manifest.reserves.find(
    (item) => item.symbol === reserve.symbol,
  )!.decimals;
  console.log({
    symbol: reserve.symbol,
    supplied: fromRawAmount(reserve.suppliedRaw, decimals),
    borrowed: fromRawAmount(reserve.borrowedRaw, decimals),
    badDebt: reserve.badDebtRaw === null ? null : fromRawAmount(reserve.badDebtRaw, decimals),
    collateralEnabled: reserve.collateralEnabled,
  });
}
```

Check `healthFactorStatus` for `noDebt`, `saturated` or `finite`. Only `finite` has a numeric `healthFactor`. Preserve zero as a real value.

## Claim rewards

```ts
import { K2Client, type K2Signer } from "@kinetic-k2/sdk";

declare const signer: K2Signer;
const account = "G...";
const client = K2Client.mainnet();
const plan = await client.planClaimRewards({
  account,
  symbols: ["USDC", "XLM"],
});
const result = await client.execute(plan, signer, account);

if (result.failed) {
  throw result.failed.error;
}
```

Current reward funding can be zero. A claim can therefore return no tokens.

## Error handling

```ts
import {
  K2Client,
  K2RpcError,
  decodeContractError,
} from "@kinetic-k2/sdk";

const account = "G...";
const client = K2Client.mainnet();
const plan = await client.planBorrow({
  account,
  asset: "USDC",
  amount: "1",
});
const preview = await client.simulatePlan(plan, account);

if (preview.failed) {
  const error = preview.failed.error;
  const decoded = error instanceof K2RpcError
    ? error.contractError
    : decodeContractError(error);
  console.error(decoded ?? error);
}
```

`K2RpcError.phase` is `simulate`, `submit`, or `confirm`. `contractError` gives the code, name and meaning for recognized diagnostics. Direct reads and simulations against the manifest oracle use oracle codes. Other calls default to router codes. For a nested oracle failure, use `decodeContractError(error, "oracle")` after identifying the emitter.

A nested token or oracle error can reuse a router number. Keep the failing contract ID in your support logs.

## RPC fallback and finality

The client tries every configured RPC URL for retryable network and rate-limit failures. It uses exponential backoff for each endpoint.

After submission, the client checks transaction status once per second. It checks up to 300 times. It resubmits the same signed transaction every 12 checks while the transaction remains missing. A successful result includes the transaction hash and ledger.

Do not submit the same plan from a second process while the first process checks finality. Wait for the result or inspect transaction history first.
