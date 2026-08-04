import { K2ConfigError } from "./errors.js";

export type K2ManifestReserve = {
  symbol: string;
  underlying: string;
  aToken: string;
  debtToken: string;
  decimals: number;
};

export type K2Manifest = {
  contracts: {
    router: string;
    oracle: string;
    incentives: string;
    poolConfigurator: string;
    treasury: string;
  };
  reserves: K2ManifestReserve[];
  networkPassphrase: string;
  rpcUrls: string[];
};

const MAINNET_PASSPHRASE = "Public Global Stellar Network ; September 2015";
const CONTRACT_ID_PATTERN = /^C[A-Z2-7]{55}$/;

function recordValue(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new K2ConfigError(`${label} must be an object.`);
  }
  return value as Record<string, unknown>;
}

function stringValue(record: Record<string, unknown>, key: string, label: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new K2ConfigError(`${label}.${key} must be a non-empty string.`);
  }
  return value.trim();
}

function contractId(record: Record<string, unknown>, key: string): string {
  const value = stringValue(record, key, "contracts");
  if (!CONTRACT_ID_PATTERN.test(value)) {
    throw new K2ConfigError(`contracts.${key} must be a Stellar contract ID.`);
  }
  return value;
}

export function validateK2Manifest(json: unknown): K2Manifest {
  const input = recordValue(json, "Manifest");
  const contractsInput = recordValue(input.contracts, "contracts");
  const contracts = {
    router: contractId(contractsInput, "router"),
    oracle: contractId(contractsInput, "oracle"),
    incentives: contractId(contractsInput, "incentives"),
    poolConfigurator: contractId(contractsInput, "poolConfigurator"),
    treasury: contractId(contractsInput, "treasury")
  };

  const rawReserves = input.reserves;
  if (!Array.isArray(rawReserves) || rawReserves.length === 0) {
    throw new K2ConfigError("reserves must contain at least one reserve.");
  }
  const symbols = new Set<string>();
  const addresses = new Set(Object.values(contracts));
  const reserves = rawReserves.map((rawReserve, index): K2ManifestReserve => {
    const reserve = recordValue(rawReserve, `reserves[${index}]`);
    const symbol = stringValue(reserve, "symbol", `reserves[${index}]`);
    if (symbols.has(symbol.toUpperCase())) {
      throw new K2ConfigError(`reserves[${index}].symbol duplicates ${symbol}.`);
    }
    symbols.add(symbol.toUpperCase());

    const ids = ["underlying", "aToken", "debtToken"].map((key) => {
      const value = stringValue(reserve, key, `reserves[${index}]`);
      if (!CONTRACT_ID_PATTERN.test(value)) {
        throw new K2ConfigError(`reserves[${index}].${key} must be a Stellar contract ID.`);
      }
      if (addresses.has(value)) {
        throw new K2ConfigError(`reserves[${index}].${key} duplicates another contract ID.`);
      }
      addresses.add(value);
      return value;
    });
    const decimals = reserve.decimals;
    if (!Number.isInteger(decimals) || (decimals as number) < 0 || (decimals as number) > 18) {
      throw new K2ConfigError(`reserves[${index}].decimals must be an integer from 0 through 18.`);
    }
    return {
      symbol,
      underlying: ids[0] as string,
      aToken: ids[1] as string,
      debtToken: ids[2] as string,
      decimals: decimals as number
    };
  });

  const networkPassphrase = stringValue(input, "networkPassphrase", "Manifest");
  if (networkPassphrase !== MAINNET_PASSPHRASE) {
    throw new K2ConfigError("networkPassphrase must be the Stellar public mainnet passphrase.");
  }
  if (!Array.isArray(input.rpcUrls) || input.rpcUrls.length === 0) {
    throw new K2ConfigError("rpcUrls must contain at least one URL.");
  }
  const rpcUrls = [...new Set(input.rpcUrls.map((value, index) => {
    if (typeof value !== "string") {
      throw new K2ConfigError(`rpcUrls[${index}] must be a string.`);
    }
    try {
      const url = new URL(value);
      if (url.protocol !== "https:") {
        throw new Error("not HTTPS");
      }
      return url.toString().replace(/\/$/, "");
    } catch {
      throw new K2ConfigError(`rpcUrls[${index}] must be a valid HTTPS URL.`);
    }
  }))];

  return { contracts, reserves, networkPassphrase, rpcUrls };
}

export function reserveForSymbol(manifest: K2Manifest, symbolOrAssetAddress: string): K2ManifestReserve {
  const query = symbolOrAssetAddress.trim();
  const reserve = manifest.reserves.find(
    (candidate) => candidate.symbol.toUpperCase() === query.toUpperCase() || candidate.underlying === query
  );
  if (!reserve) {
    throw new K2ConfigError(`Manifest does not include reserve ${symbolOrAssetAddress}.`);
  }
  return reserve;
}
