# K2 SDK

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

K2 is an Aave V3-style lending protocol on Stellar Soroban. This repository provides a TypeScript SDK, a language-neutral contract reference, and runnable integration examples for K2 mainnet.

## Quick start

Install the SDK directly from GitHub. Version 0.1.0 is repository-only and is not published to npm.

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

```ts
import { K2Client } from "@kinetic-k2/sdk";

const client = K2Client.mainnet();
const usdc = await client.getMarket("USDC");

console.log({
  market: usdc.symbol,
  supplyApyPercent: usdc.supplyApyPercent,
  borrowAprPercent: usdc.borrowAprPercent,
  utilizationBps: usdc.utilizationBps,
});
```

Read-only calls do not require a wallet or signature.

## Choose an integration

| Product scope | SDK features | Start here |
| --- | --- | --- |
| Yield wallet | Supply, withdraw, and market rates | [Integration guide](docs/integration-guide.md#deposit-and-earn) |
| Full lending wallet | Supply, withdraw, borrow, repay, collateral, and positions | [Integration guide](docs/integration-guide.md) |
| Advanced contract client | Liquidation, flash loans, or collateral swaps | [Contract interface](docs/contract-interface.md) |

Advanced clients can generate Stellar bindings directly:

```bash
stellar contract bindings typescript \
  --contract-id CCTUJZLYFAW7ZNQD2SXMUZIHBUUJJICYRKWLZJ6SK6TGNAWNXOJIV6J7 \
  --rpc-url https://soroban-rpc.mainnet.stellar.gateway.fm
```

## Repository map

- [`src/`](src/) contains the TypeScript SDK.
- [`docs/`](docs/) contains protocol and wallet integration references.
- [`examples/`](examples/) contains Node.js and browser examples.
- [`test/`](test/) contains deterministic unit tests.

## Documentation

- [Concepts](docs/concepts.md)
- [Mainnet addresses](docs/addresses.md)
- [Contract interface](docs/contract-interface.md)
- [Integration guide](docs/integration-guide.md)
- [Wallet signing](docs/wallet-signing.md)
- [Precision and units](docs/precision-and-units.md)
- [Integration gotchas](docs/gotchas.md)

## License

Apache-2.0. Copyright 2026 Kinetic K2.
