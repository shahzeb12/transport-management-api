import { Queue } from "bullmq";
import IORedis from "ioredis";

import { env } from "../config/env";
import type { SimulationStepPayload } from "../modules/simulation/simulation.service";

export const VEHICLE_SIMULATION_QUEUE = "vehicle-simulation";
export const SIMULATION_STEP_JOB = "advance";

let connection: IORedis | undefined;
let queue: Queue<SimulationStepPayload> | undefined;

function getQueueConnection(): IORedis {
  if (!connection) {
    connection = new IORedis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableOfflineQueue: false,
      connectTimeout: 5_000,
    });

    connection.on("error", (error) => {
      console.error("Vehicle simulation queue Redis error:", error.message);
    });
  }

  return connection;
}

export function getVehicleSimulationQueue(): Queue<SimulationStepPayload> {
  if (!queue) {
    queue = new Queue<SimulationStepPayload>(VEHICLE_SIMULATION_QUEUE, {
      connection: getQueueConnection(),
      defaultJobOptions: {
        attempts: 1,
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 100 },
      },
    });
  }

  return queue;
}

export async function enqueueSimulationStep(
  payload: SimulationStepPayload,
  delayMs = 0
): Promise<void> {
  await getVehicleSimulationQueue().add(SIMULATION_STEP_JOB, payload, {
    delay: delayMs,
  });
}

export async function closeVehicleSimulationQueue(): Promise<void> {
  if (queue) {
    await queue.close();
    queue = undefined;
  }

  if (connection) {
    await connection.quit();
    connection = undefined;
  }
}
