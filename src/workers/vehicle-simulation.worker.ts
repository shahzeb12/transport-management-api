import { Worker, type Job } from "bullmq";

import { env } from "../config/env";
import {
  VEHICLE_SIMULATION_QUEUE,
  enqueueSimulationStep,
} from "../queues/vehicle-simulation.queue";
import {
  advanceSimulation,
  type AdvanceSimulationResult,
  type SimulationStepPayload,
} from "../modules/simulation/simulation.service";

export async function processSimulationStep(
  job: Job<SimulationStepPayload>
): Promise<AdvanceSimulationResult> {
  const result = await advanceSimulation(job.data);

  if (result.status === "advanced") {
    await enqueueSimulationStep(job.data, result.nextDelayMs);
  }

  return result;
}

export function startVehicleSimulationWorker(
  options: { concurrency?: number } = {}
): Worker<SimulationStepPayload> {
  const worker = new Worker<SimulationStepPayload>(
    VEHICLE_SIMULATION_QUEUE,
    processSimulationStep,
    {
      connection: {
        url: env.REDIS_URL,
        maxRetriesPerRequest: null,
      },
      concurrency: options.concurrency ?? 2,
    }
  );

  worker.on("failed", (job, error) => {
    console.error(
      `[vehicle-simulation] job ${job?.id ?? "unknown"} failed:`,
      error.message
    );
  });

  return worker;
}
