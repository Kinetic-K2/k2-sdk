import { type K2Manifest } from "./manifest.js";
import { type K2Signer, type K2TxPlan, type K2TxStep } from "./plans.js";
import { type K2Simulation, type K2Submission } from "./rpc.js";

export type K2ExecutionClient = {
  manifest: K2Manifest;
  simulate(sourceAccount: string, spec: K2TxStep["spec"]): Promise<K2Simulation>;
  submitSigned(signedXdr: string): Promise<K2Submission>;
};

export type K2StepResult = {
  step: K2TxStep;
  simulation: K2Simulation;
  submission: K2Submission;
};

export type K2ExecutionResult = {
  completed: K2StepResult[];
  failed?: { step: K2TxStep; error: unknown };
};

export type K2PlanSimulationResult = {
  completed: Array<{ step: K2TxStep; simulation: K2Simulation }>;
  failed?: { step: K2TxStep; error: unknown };
};

export async function execute(
  client: K2ExecutionClient,
  plan: K2TxPlan,
  signer: K2Signer,
  account: string
): Promise<K2ExecutionResult> {
  const completed: K2StepResult[] = [];
  for (const step of plan.steps) {
    try {
      const simulation = await client.simulate(account, step.spec);
      const signedXdr = await signer(simulation.preparedXdr, {
        networkPassphrase: client.manifest.networkPassphrase,
        address: account
      });
      const submission = await client.submitSigned(signedXdr);
      completed.push({ step, simulation, submission });
    } catch (error) {
      return { completed, failed: { step, error } };
    }
  }
  return { completed };
}

export async function simulatePlan(
  client: K2ExecutionClient,
  plan: K2TxPlan,
  account: string
): Promise<K2PlanSimulationResult> {
  const completed: K2PlanSimulationResult["completed"] = [];
  for (const step of plan.steps) {
    try {
      completed.push({ step, simulation: await client.simulate(account, step.spec) });
    } catch (error) {
      return { completed, failed: { step, error } };
    }
  }
  return { completed };
}
