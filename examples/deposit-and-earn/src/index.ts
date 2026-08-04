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
const submit = process.argv.includes("--submit");
const client = K2Client.mainnet({ sourceAccount: account });

function printSimulation(label: string, plan: K2TxPlan): Promise<boolean> {
  return client.simulatePlan(plan, account).then((preview) => {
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
  });
}

const supplyPlan = await client.planSupply({ account, asset: "USDC", amount });
const supplyOk = await printSimulation("Supply", supplyPlan);
if (!supplyOk && supplyPlan.steps[0]?.kind === "approve") {
  console.log(
    "Expected in simulate-only mode: the approve step is only simulated, so the router call sees no allowance.",
  );
  console.log("--submit executes the approval first. See docs/integration-guide.md, Transaction model.");
}

if (!submit) {
  const position = await client.getPosition(account);
  console.log("Current position", position.accountData);
  const usdcPosition = position.reserves.find((reserve) => reserve.symbol === "USDC");
  if (!usdcPosition || usdcPosition.suppliedRaw === 0n) {
    console.log("This account has no supplied USDC, so the withdraw simulation below fails.");
  }
  const withdrawPlan = await client.planWithdraw({ account, asset: "USDC", amount: "max" });
  await printSimulation("Withdraw", withdrawPlan);
  console.log("SIMULATE-ONLY complete. Add --submit only when you intend to move real mainnet funds.");
  process.exit(0);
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
const answer = await prompt.question(`Type SUBMIT to supply ${amount} USDC on mainnet and then withdraw it: `);
prompt.close();
if (answer !== "SUBMIT") {
  throw new Error("Submission cancelled.");
}

const signer: K2Signer = async (unsignedXdr, context) => {
  const transaction = new Transaction(unsignedXdr, context.networkPassphrase);
  transaction.sign(keypair);
  return transaction.toXDR();
};
const supplyResult = await client.execute(supplyPlan, signer, account);
if (supplyResult.failed) {
  throw supplyResult.failed.error;
}
console.log("Supply confirmed", supplyResult.completed.map((step) => step.submission.hash));
console.log("Position after supply", (await client.getPosition(account)).accountData);

const withdrawPlan = await client.planWithdraw({ account, asset: "USDC", amount: "max" });
const withdrawResult = await client.execute(withdrawPlan, signer, account);
if (withdrawResult.failed) {
  throw withdrawResult.failed.error;
}
console.log("Withdraw confirmed", withdrawResult.completed.map((step) => step.submission.hash));
