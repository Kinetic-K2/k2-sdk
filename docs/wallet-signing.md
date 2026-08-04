# Wallet signing

The SDK never reads or stores a private key. An integration supplies one signing function:

```ts
export type K2Signer = (
  unsignedXdr: string,
  context: {
    networkPassphrase: string;
    address: string;
  },
) => Promise<string>;
```

The function must return the signed transaction-envelope XDR. It must sign for `context.address` on `context.networkPassphrase`.

The SDK gives the signer a prepared Soroban transaction. The prepared transaction includes the resource footprint and resource fee from simulation.

## Freighter

Freighter provides a direct browser adapter through `@stellar/freighter-api`:

```ts
import { signTransaction } from "@stellar/freighter-api";
import type { K2Signer } from "@kinetic-k2/sdk";

export const freighterSigner: K2Signer = async (unsignedXdr, context) => {
  const result = await signTransaction(unsignedXdr, {
    networkPassphrase: context.networkPassphrase,
    address: context.address,
  });
  if (result.error) {
    throw new Error(result.error);
  }
  if (!result.signedTxXdr) {
    throw new Error("Freighter did not return signed transaction XDR.");
  }
  return result.signedTxXdr;
};
```

Before signing, check the active Freighter address and network. Reject a result if the reported signer address differs from the connected account.

A browser Ledger account can use the same adapter when Freighter manages the Ledger connection.

## WalletConnect and Ledger Live

Request the Stellar method `stellar_signXDR` on the active session:

```ts
import type { K2Signer } from "@kinetic-k2/sdk";

export function walletConnectSigner(
  client: {
    request(input: {
      topic: string;
      chainId: string;
      request: { method: string; params: { xdr: string } };
    }): Promise<unknown>;
  },
  topic: string,
  chainId: string,
): K2Signer {
  return async (unsignedXdr) => {
    const result = await client.request({
      topic,
      chainId,
      request: {
        method: "stellar_signXDR",
        params: { xdr: unsignedXdr },
      },
    });
    if (typeof result === "string") {
      return result;
    }
    const signed = result as { signedXdr?: string; signedXDR?: string };
    const xdr = signed.signedXdr ?? signed.signedXDR;
    if (!xdr) {
      throw new Error("WalletConnect did not return signed transaction XDR.");
    }
    return xdr;
  };
}
```

Use the Stellar mainnet chain identifier that your WalletConnect wallet declares. Ledger Live can sign through a WalletConnect session. Keep the Ledger confirmation screen as the final user authority.

## LOBSTR browser extension

LOBSTR integrations can use an injected extension API or its `window.postMessage` protocol. Prefer the injected API when it exists:

```ts
import type { K2Signer } from "@kinetic-k2/sdk";

type LobstrApi = {
  signTransaction(xdr: string): Promise<string | { signedData?: string }>;
};

declare global {
  interface Window {
    lobstrSignerExtensionApi?: LobstrApi;
  }
}

export const lobstrSigner: K2Signer = async (unsignedXdr) => {
  const api = window.lobstrSignerExtensionApi;
  if (!api) {
    throw new Error("LOBSTR signer extension is not available.");
  }
  const result = await api.signTransaction(unsignedXdr);
  if (typeof result === "string") {
    return result;
  }
  if (!result.signedData) {
    throw new Error("LOBSTR did not return signed transaction XDR.");
  }
  return result.signedData;
};
```

For `postMessage`, send `LOBSTR_EXTERNAL_MSG_REQUEST` with a unique message ID, the paired connection key, request type `SIGN_TRANSACTION`, and the XDR. Accept only a matching `LOBSTR_EXTERNAL_MSG_RESPONSE`. Validate the page origin, message ID, and connected account. Remove the response listener after success, rejection, or timeout.

## Telegram and native Ledger applications

A wallet that already signs Stellar transaction envelopes needs only a thin adapter:

1. Receive the prepared envelope XDR from the SDK.
2. Decode and review the Soroban invocation for the user.
3. Sign the envelope hash with the connected Stellar account.
4. Add the decorated signature to the envelope.
5. Return the full signed envelope XDR.

A Telegram wallet can send the XDR through its existing approval screen. A Ledger native application can use its existing Stellar APDU flow. Neither integration must expose key material to the SDK.

## Read and simulation paths

`getMarkets`, `getMarket`, and `getPosition` do not call a signer. `simulatePlan` also needs no signature.

Use simulation before the signing prompt. Show the function, asset, amount, destination, and estimated fee. Sign only the prepared XDR returned by that simulation.
