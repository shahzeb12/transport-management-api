import { randomUUID } from "node:crypto";

import { TripStatus } from "../../../generated/prisma/client";
import type { PrismaClient } from "../../../generated/prisma/client";

import { prisma } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import { coordinatesFrom, haversineKm, moveTowards } from "../../utils/geo";
import { publishFleetEvent } from "../tracking/tracking.events";
import {
  createRedisSimulationStore,
  type SimulationState,
  type SimulationStore,
} from "./simulation.store";

export const SIMULATION_TICK_MS = 2_000;

const simulationStore = createRedisSimulationStore();

export interface SimulationStepPayload {
  vehicleId: string;
  companyId: string;
  tripId: string;
  runId: string;
}

export type AdvanceSimulationResult =
  | { status: "advanced"; nextDelayMs: number }
  | { status: "arrived" }
  | { status: "stopped" };

interface AdvanceDeps {
  store?: SimulationStore;
  db?: PrismaClient;
}

interface StartSimulationDeps {
  store?: SimulationStore;
  db?: PrismaClient;
}

export async function startSimulation(
  vehicleId: string,
  companyId: string,
  speedKmh: number,
  deps: StartSimulationDeps = {}
): Promise<SimulationState> {
  const store = deps.store ?? simulationStore;
  const db = deps.db ?? prisma;

  const vehicle = await db.vehicle.findFirst({
    where: { id: vehicleId, companyId },
  });

  if (!vehicle) {
    throw new ApiError(404, "Vehicle not found");
  }

  const trip = await db.trip.findFirst({
    where: {
      vehicleId,
      companyId,
      status: { in: [TripStatus.SCHEDULED, TripStatus.IN_PROGRESS] },
    },
    orderBy: { departureAt: "asc" },
  });

  if (!trip) {
    throw new ApiError(409, "Vehicle has no active trip to simulate");
  }

  if (
    !coordinatesFrom(trip.originLat, trip.originLng) ||
    !coordinatesFrom(trip.destinationLat, trip.destinationLng)
  ) {
    throw new ApiError(
      400,
      "Trip needs origin and destination coordinates to simulate movement"
    );
  }

  const existing = await store.get(vehicleId);
  if (existing?.active) {
    throw new ApiError(409, "A simulation is already running for this vehicle");
  }

  const state: SimulationState = {
    vehicleId,
    companyId,
    tripId: trip.id,
    speedKmh,
    active: true,
    runId: randomUUID(),
    startedAt: new Date().toISOString(),
  };

  await store.set(vehicleId, state);

  return state;
}

export async function stopSimulation(
  vehicleId: string,
  companyId: string,
  store: SimulationStore = simulationStore
): Promise<void> {
  const state = await store.get(vehicleId);

  if (!state || state.companyId !== companyId) {
    return;
  }

  await store.delete(vehicleId);
}

export async function getSimulation(
  vehicleId: string,
  companyId: string,
  store: SimulationStore = simulationStore
): Promise<SimulationState | null> {
  const state = await store.get(vehicleId);

  if (!state || state.companyId !== companyId) {
    return null;
  }

  return state;
}

export async function updateSimulationSpeed(
  vehicleId: string,
  companyId: string,
  speedKmh: number,
  store: SimulationStore = simulationStore
): Promise<SimulationState> {
  const state = await store.get(vehicleId);

  if (!state || state.companyId !== companyId || !state.active) {
    throw new ApiError(404, "No active simulation for this vehicle");
  }

  const updated: SimulationState = { ...state, speedKmh };
  await store.set(vehicleId, updated);

  return updated;
}

export async function advanceSimulation(
  payload: SimulationStepPayload,
  deps: AdvanceDeps = {}
): Promise<AdvanceSimulationResult> {
  const store = deps.store ?? simulationStore;
  const db = deps.db ?? prisma;

  const state = await store.get(payload.vehicleId);

  if (
    !state ||
    !state.active ||
    state.tripId !== payload.tripId ||
    state.runId !== payload.runId
  ) {
    return { status: "stopped" };
  }

  const trip = await db.trip.findFirst({
    where: { id: payload.tripId, companyId: payload.companyId },
    include: { vehicle: true },
  });

  if (
    !trip ||
    trip.status === TripStatus.CANCELLED ||
    trip.status === TripStatus.COMPLETED
  ) {
    await store.delete(payload.vehicleId);
    return { status: "stopped" };
  }

  const destination = coordinatesFrom(
    trip.destinationLat,
    trip.destinationLng
  );

  if (!destination) {
    await store.delete(payload.vehicleId);
    return { status: "stopped" };
  }

  const current =
    coordinatesFrom(trip.vehicle.currentLat, trip.vehicle.currentLng) ??
    coordinatesFrom(trip.originLat, trip.originLng);

  if (!current) {
    await store.delete(payload.vehicleId);
    return { status: "stopped" };
  }

  const stepKm = state.speedKmh * (SIMULATION_TICK_MS / 3_600_000);
  const remainingKm = haversineKm(current, destination);
  const arrived = remainingKm <= stepKm;
  const nextPosition = arrived
    ? destination
    : moveTowards(current, destination, stepKm);
  const lastLocationAt = new Date();

  await db.$transaction(async (tx) => {
    await tx.vehicle.update({
      where: { id: trip.vehicleId },
      data: {
        currentLat: nextPosition.lat,
        currentLng: nextPosition.lng,
        lastLocationAt,
      },
    });

    const nextStatus = arrived
      ? TripStatus.COMPLETED
      : trip.status === TripStatus.SCHEDULED
        ? TripStatus.IN_PROGRESS
        : undefined;

    if (nextStatus && nextStatus !== trip.status) {
      await tx.trip.update({
        where: { id: trip.id },
        data: { status: nextStatus },
      });
    }
  });

  void publishFleetEvent(payload.companyId, {
    type: "vehicle:location",
    vehicleId: trip.vehicleId,
    registrationNo: trip.vehicle.registrationNo,
    lat: nextPosition.lat,
    lng: nextPosition.lng,
    at: lastLocationAt.toISOString(),
  }).catch((error) => {
    console.error("Failed to publish simulation location event:", error);
  });

  if (arrived) {
    await store.delete(payload.vehicleId);
    return { status: "arrived" };
  }

  return { status: "advanced", nextDelayMs: SIMULATION_TICK_MS };
}
