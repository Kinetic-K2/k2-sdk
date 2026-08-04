import { K2ConfigError } from "../errors.js";
import { type K2Manifest, validateK2Manifest } from "../manifest.js";

export const MAINNET_MANIFEST_URL = "https://app.k2lend.com/k2-mainnet-manifest.json";

export const MAINNET: K2Manifest = validateK2Manifest({
  contracts: {
    router: "CCTUJZLYFAW7ZNQD2SXMUZIHBUUJJICYRKWLZJ6SK6TGNAWNXOJIV6J7",
    oracle: "CCHRZE2K5TCERZLDO5IXDUWUKLRPVE72DI3TDF2RP6EQKEW6BNOMQRMU",
    incentives: "CAAMA46SQXQKHZDWAS2CNZVAX67TOMGBVH3DVSZSMDKKVP25VGTDQIRX",
    poolConfigurator: "CAYS7DTBBBG6TDT326KYTE72L6Q7NSEI2U2CA7TKCQIWPXB2GNJWU7M4",
    treasury: "CCQ4J5VLQHM2ORP4K7GBVAJJPK5SGG23DH4RD7QEHAZDHTN7JNESNXKZ"
  },
  reserves: [
    {
      symbol: "USDC",
      underlying: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
      aToken: "CDHRPTO3NLGQ2CV75LFV6NF6ZMXIPGPID5GTAZTEICBYLMLKJICOMFZK",
      debtToken: "CBN4GDHRJN7AIARTSTUD3OK7IOCU5V6HTSOTVARFUA5KVE7XSNBZUQG6",
      decimals: 7
    },
    {
      symbol: "XLM",
      underlying: "CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA",
      aToken: "CDTHJR27QWKAPCFTZWKP7GTX3RZO7HACVAC2KLCW2RENCMOCI35ORU5K",
      debtToken: "CC3OKG4VDLGFBS7V6UTSJVP3YL3A4OLV63EMTNUU3MQ2AOAU4M65H7QG",
      decimals: 7
    },
    {
      symbol: "PYUSD",
      underlying: "CCCRWH6Q3FNP3I2I57BDLM5AFAT7O6OF6GKQOC6SSJNDAVRZ57SPHGU2",
      aToken: "CA7ELGRS4FNCYJPRZSNLF7NDD6VVOFZKFKMY56VVSG3RMNYTFQNNFUTD",
      debtToken: "CAVFE34MWBIXT4AOFXPTI7U7JTLPHKG4YWDDMRXVJOIZKG6HFJW3IHXV",
      decimals: 7
    },
    {
      symbol: "SolvBTC",
      underlying: "CBIJBDNZNF4X35BJ4FFZWCDBSCKOP5NB4PLG4SNENRMLAPYG4P5FM6VN",
      aToken: "CDDTJ7OZU2WZAEZNTUZWIRAE4EMP5CF63M3INFQWTLX4ENMYUFK6RCTX",
      debtToken: "CADGKVZKBNLPKFIWDWTRSQAPBWH77H2OPJIF3WGVL7VADVLCXDZ5CSNH",
      decimals: 8
    }
  ],
  networkPassphrase: "Public Global Stellar Network ; September 2015",
  rpcUrls: [
    "https://soroban-rpc.mainnet.stellar.gateway.fm",
    "https://mainnet.sorobanrpc.com"
  ]
});

function normalizePublishedManifest(json: unknown): unknown {
  if (!json || typeof json !== "object" || Array.isArray(json)) {
    return json;
  }
  const input = json as Record<string, unknown>;
  if (typeof input.networkPassphrase === "string") {
    return json;
  }
  const network = input.network as Record<string, unknown> | undefined;
  const contracts = input.contracts as Record<string, unknown> | undefined;
  if (!network || !contracts || !Array.isArray(input.reserves)) {
    return json;
  }
  return {
    contracts: {
      router: contracts.router,
      oracle: contracts.priceOracle,
      incentives: contracts.incentives,
      poolConfigurator: contracts.configurator,
      treasury: contracts.treasury
    },
    reserves: input.reserves.map((value) => {
      const reserve = value as Record<string, unknown>;
      return {
        symbol: reserve.symbol,
        underlying: reserve.underlyingTokenId,
        aToken: reserve.aTokenId,
        debtToken: reserve.debtTokenId,
        decimals: reserve.decimals
      };
    }),
    networkPassphrase: network.passphrase,
    rpcUrls: [network.rpcUrl, ...(Array.isArray(network.rpcUrls) ? network.rpcUrls : [])]
  };
}

export async function loadManifestFromUrl(url: string): Promise<K2Manifest> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { Accept: "application/json" } });
  } catch (cause) {
    throw new K2ConfigError(`Could not load the K2 manifest from ${url}.`, { cause });
  }
  if (!response.ok) {
    throw new K2ConfigError(`K2 manifest request returned HTTP ${response.status}.`);
  }
  let json: unknown;
  try {
    json = await response.json();
  } catch (cause) {
    throw new K2ConfigError("K2 manifest response is not valid JSON.", { cause });
  }
  return validateK2Manifest(normalizePublishedManifest(json));
}
