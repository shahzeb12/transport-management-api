import { redis } from "../../config/redis";

export interface SimulationState {
  vehicleId: string;
  companyId: string;
  tripId: string;
  speedKmh: number;
  active: boolean;
  runId: string;
  startedAt: string;
}

export interface SimulationStore {
  get(vehicleId: string): Promise<SimulationState | null>;
  set(vehicleId: string, state: SimulationState): Promise<void>;
  delete(vehicleId: string): Promise<void>;
}

const KEY_PREFIX = "simulation:";
const TTL_SECONDS = 24 * 60 * 60;

const stateKey = (vehicleId: string) => `${KEY_PREFIX}${vehicleId}`;

export function createRedisSimulationStore(): SimulationStore {
  return {
    async get(vehicleId) {
      const raw = await redis.get(stateKey(vehicleId));
      if (!raw) {
        return null;
      }

      try {
        return JSON.parse(raw) as SimulationState;
      } catch {
        return null;
      }
    },
    async set(vehicleId, state) {
      await redis.set(stateKey(vehicleId), JSON.stringify(state), {
        EX: TTL_SECONDS,
      });
    },
    async delete(vehicleId) {
      await redis.del(stateKey(vehicleId));
    },
  };
}

export function createMemorySimulationStore(): SimulationStore {
  const entries = new Map<string, SimulationState>();

  return {
    async get(vehicleId) {
      return entries.get(vehicleId) ?? null;
    },
    async set(vehicleId, state) {
      entries.set(vehicleId, { ...state });
    },
    async delete(vehicleId) {
      entries.delete(vehicleId);
    },
  };
}
