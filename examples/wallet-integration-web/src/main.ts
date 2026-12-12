import { requestAccess, signTransaction } from "@stellar/freighter-api";
import { K2Client, fromRawAmount, type K2Market, type K2Signer } from "@kinetic-k2/sdk";
import "./style.css";

const client = K2Client.mainnet();
const connectButton = document.querySelector<HTMLButtonElement>("#connect")!;
const marketStatus = document.querySelector<HTMLElement>("#market-status")!;
const marketsBody = document.querySelector<HTMLTableSectionElement>("#markets")!;
const supplyForm = document.querySelector<HTMLFormElement>("#supply-form")!;
const assetInput = document.querySelector<HTMLSelectElement>("#asset")!;
const amountInput = document.querySelector<HTMLInputElement>("#amount")!;
const actionStatus = document.querySelector<HTMLElement>("#action-status")!;
let connectedAccount: string | null = null;

function renderMarkets(markets: K2Market[]): void {
  marketsBody.replaceChildren(...markets.map((market) => {
    const row = document.createElement("tr");
    const values = [
      market.symbol,
      `${market.supplyApyPercent.toFixed(3)}%`,
      `${market.borrowAprPercent.toFixed(3)}%`,
      market.utilizationBps === null ? "Unknown" : `${(market.utilizationBps / 100).toFixed(2)}%`,
      market.availableCashRaw === null ? "Unknown" : fromRawAmount(market.availableCashRaw, market.decimals)
    ];
    row.replaceChildren(...values.map((value) => {
      const cell = document.createElement("td");
      cell.textContent = value;
      return cell;
    }));
    return row;
  }));
}

async function loadMarkets(): Promise<void> {
  marketStatus.textContent = "Loading live market data…";
  try {
    const markets = await client.getMarkets();
    renderMarkets(markets);
    marketStatus.textContent = `Loaded ${markets.length} live reserves.`;
  } catch (error) {
    marketStatus.textContent = error instanceof Error ? error.message : String(error);
  }
}

connectButton.addEventListener("click", async () => {
  connectButton.disabled = true;
  try {
    const result = await requestAccess();
    if (result.error || !result.address) {
      throw new Error(result.error ?? "Freighter did not return an account.");
    }
    connectedAccount = result.address;
    connectButton.textContent = `${result.address.slice(0, 6)}…${result.address.slice(-4)}`;
    actionStatus.textContent = "Freighter connected. Review every transaction in the wallet.";
  } catch (error) {
    actionStatus.textContent = error instanceof Error ? error.message : String(error);
  } finally {
    connectButton.disabled = false;
  }
});

const freighterSigner: K2Signer = async (unsignedXdr, context) => {
  const result = await signTransaction(unsignedXdr, {
    networkPassphrase: context.networkPassphrase,
    address: context.address
  });
  if (result.error || !result.signedTxXdr) {
    throw new Error(result.error ?? "Freighter did not return signed transaction XDR.");
  }
  return result.signedTxXdr;
};

supplyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!connectedAccount) {
    actionStatus.textContent = "Connect Freighter before you supply.";
    return;
  }
  const submitButton = supplyForm.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  submitButton.disabled = true;
  try {
    actionStatus.textContent = "Reading allowance and building the plan…";
    const plan = await client.planSupply({
      account: connectedAccount,
      asset: assetInput.value,
      amount: amountInput.value
    });
    if (plan.steps.length === 1) {
      const preview = await client.simulatePlan(plan, connectedAccount);
      if (preview.failed) {
        throw preview.failed.error;
      }
      actionStatus.textContent =
        `supply: estimated fee ${preview.completed[0].simulation.estimatedFeeStroops} stroops. Approve in Freighter.`;
    } else {
      actionStatus.textContent =
        `Approve ${plan.steps.length} transactions in Freighter: token approve, then supply. ` +
        "The supply fee is estimated after the approval executes.";
    }
    const result = await client.execute(plan, freighterSigner, connectedAccount);
    if (result.failed) {
      throw result.failed.error;
    }
    actionStatus.textContent = result.completed
      .map((step) => `${step.step.kind}: ${step.submission.hash}`)
      .join("\n");
    await loadMarkets();
  } catch (error) {
    actionStatus.textContent = error instanceof Error ? error.message : String(error);
  } finally {
    submitButton.disabled = false;
  }
});

void loadMarkets();
