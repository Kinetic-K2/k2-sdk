// WARNING: --submit signs transactions and moves real K2 mainnet funds.
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { Keypair, Transaction } from "@stellar/stellar-sdk";
import {
  K2Client,
  K2RpcError,
  decodeContractError,
  type K2Signer,
  type K2TxPlan
} from "@kinetic-k2/sdk";

const accountEnv = process.env.K2_ACCOUNT;
if (!accountEnv) {
  throw new Error("Set K2_ACCOUNT to a funded public Stellar account.");
}
const account: string = accountEnv;
const amount = process.env.K2_AMOUNT ?? "0.0000001";
const asset = process.env.K2_ASSET ?? "USDC";
const submit = process.argv.includes("--submit");
const client = K2Client.mainnet({ sourceAccount: account });
if (!client.manifest.reserves.some((reserve) => reserve.symbol === asset)) {
  throw new Error(`Unknown asset ${asset}. Use one of: ${client.manifest.reserves.map((r) => r.symbol).join(", ")}.`);
}

async function printSimulation(label: string, plan: K2TxPlan): Promise<boolean> {
  const preview = await client.simulatePlan(plan, account);
  for (const completed of preview.completed) {
    console.log(`${label} ${completed.step.kind}: estimated fee ${completed.simulation.estimatedFeeStroops} stroops`);
  }
  if (!preview.failed) {
    return true;
  }
  const error = preview.failed.error;
  const decoded = error instanceof K2RpcError ? error.contractError : decodeContractError(error);
  console.log(`${label} ${preview.failed.step.kind}:`, decoded ?? error);
  return false;
}

const borrowPlan = await client.planBorrow({ account, asset, amount });
console.log(`${asset} trustline required:`, borrowPlan.requiresTrustline);
if (borrowPlan.requiresTrustline) {
  console.log(
    `The borrow simulation below fails until the ${asset} trustline exists. K2_ASSET=XLM demonstrates a trustline-free borrow.`,
  );
}
await printSimulation("Borrow", borrowPlan);

if (!submit) {
  const position = await client.getPosition(account);
  console.log("Current position", position.accountData);
  if (position.accountData.totalDebtUsd === 0) {
    console.log(`This account has no debt, so the repay simulation below fails with NoDebtOfRequestedType.`);
  }
  const repayPlan = await client.planRepay({ account, asset, amount: "max" });
  await printSimulation("Repay", repayPlan);
  console.log("SIMULATE-ONLY complete. Add --submit only when you intend to move real mainnet funds.");
  process.exit(0);
}

if (borrowPlan.requiresTrustline) {
  throw new Error(`Create the ${asset} trustline in your wallet before --submit.`);
}
const secret = process.env.K2_SECRET_KEY;
if (!secret) {
  throw new Error("--submit requires K2_SECRET_KEY.");
}
const keypair = Keypair.fromSecret(secret);
if (keypair.publicKey() !== account) {
  throw new Error("K2_SECRET_KEY does not match K2_ACCOUNT.");
}
const prompt = createInterface({ input, output });
const answer = await prompt.question(`Type SUBMIT to borrow ${amount} ${asset} on mainnet and then repay it: `);
prompt.close();
if (answer !== "SUBMIT") {
  throw new Error("Submission cancelled.");
}

const signer: K2Signer = async (unsignedXdr, context) => {
  const transaction = new Transaction(unsignedXdr, context.networkPassphrase);
  transaction.sign(keypair);
  return transaction.toXDR();
};
const borrowResult = await client.execute(borrowPlan, signer, account);
if (borrowResult.failed) {
  throw borrowResult.failed.error;
}
console.log("Borrow confirmed", borrowResult.completed.map((step) => step.submission.hash));
console.log("Position after borrow", (await client.getPosition(account)).accountData);

const repayPlan = await client.planRepay({ account, asset, amount: "max" });
const repayResult = await client.execute(repayPlan, signer, account);
if (repayResult.failed) {
  throw repayResult.failed.error;
}
console.log("Repay confirmed", repayResult.completed.map((step) => step.submission.hash));
