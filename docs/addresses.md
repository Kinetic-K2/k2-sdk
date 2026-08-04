# K2 mainnet addresses

Use the [live mainnet manifest](https://app.k2lend.com/k2-mainnet-manifest.json) as the current source. The SDK embeds the same user-facing topology for offline configuration.

## Network

| Item | Value |
| --- | --- |
| Network passphrase | `Public Global Stellar Network ; September 2015` |
| Primary Soroban RPC | `https://soroban-rpc.mainnet.stellar.gateway.fm` |
| Fallback Soroban RPC | `https://mainnet.sorobanrpc.com` |
| Horizon | `https://horizon.stellar.org` |

## Core contracts

| Contract | Contract ID |
| --- | --- |
| Router | `CCTUJZLYFAW7ZNQD2SXMUZIHBUUJJICYRKWLZJ6SK6TGNAWNXOJIV6J7` |
| Price oracle | `CCHRZE2K5TCERZLDO5IXDUWUKLRPVE72DI3TDF2RP6EQKEW6BNOMQRMU` |
| Incentives | `CAAMA46SQXQKHZDWAS2CNZVAX67TOMGBVH3DVSZSMDKKVP25VGTDQIRX` |
| Pool configurator | `CAYS7DTBBBG6TDT326KYTE72L6Q7NSEI2U2CA7TKCQIWPXB2GNJWU7M4` |
| Treasury | `CCQ4J5VLQHM2ORP4K7GBVAJJPK5SGG23DH4RD7QEHAZDHTN7JNESNXKZ` |

## Reserves

| Symbol | Underlying | aToken | Debt token | Decimals |
| --- | --- | --- | --- | ---: |
| USDC | `CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75` | `CDHRPTO3NLGQ2CV75LFV6NF6ZMXIPGPID5GTAZTEICBYLMLKJICOMFZK` | `CBN4GDHRJN7AIARTSTUD3OK7IOCU5V6HTSOTVARFUA5KVE7XSNBZUQG6` | 7 |
| XLM | `CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA` | `CDTHJR27QWKAPCFTZWKP7GTX3RZO7HACVAC2KLCW2RENCMOCI35ORU5K` | `CC3OKG4VDLGFBS7V6UTSJVP3YL3A4OLV63EMTNUU3MQ2AOAU4M65H7QG` | 7 |
| PYUSD | `CCCRWH6Q3FNP3I2I57BDLM5AFAT7O6OF6GKQOC6SSJNDAVRZ57SPHGU2` | `CA7ELGRS4FNCYJPRZSNLF7NDD6VVOFZKFKMY56VVSG3RMNYTFQNNFUTD` | `CAVFE34MWBIXT4AOFXPTI7U7JTLPHKG4YWDDMRXVJOIZKG6HFJW3IHXV` | 7 |
| SolvBTC | `CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN` | `CDDTJ7OZU2WZAEZNTUZWIRAE4EMP5CF63M3INFQWTLX4ENMYUFK6RCTX` | `CADGKVZKBNLPKFIWDWTRSQAPBWH77H2OPJIF3WGVL7VADVLCXDZ5CSNH` | 8 |

## Current reserve parameters

Caps use whole tokens on-chain. Convert a cap to smallest units only when you compare it with a raw token amount.

| Symbol | LTV | Liquidation threshold | Liquidation bonus | Supply cap | Borrow cap |
| --- | ---: | ---: | ---: | ---: | ---: |
| USDC | 80% | 85% | 5% | 125,000 | 100,000 |
| XLM | 65% | 75% | 10% | 645,000 | 450,000 |
| PYUSD | 80% | 85% | 5% | 125,000 | 100,000 |
| SolvBTC | 70% | 75% | 10% | 3 | 2 |

Parameter values above were read from the on-chain reserve bitmaps on 2026-08-04. They can change without an SDK release. `getMarkets()` returns the current values; the manifest's `params` block is advisory and can lag the chain.
