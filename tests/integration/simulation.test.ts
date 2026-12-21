import { afterAll, describe, expect, test } from "bun:test";

import { testPrisma } from "./test-database";
import {
  advanceSimulation,
  SIMULATION_TICK_MS,
} from "../../src/modules/simulation/simulation.service";
import {
  createMemorySimulationStore,
  type SimulationState,
  type SimulationStore,
} from "../../src/modules/simulation/simulation.store";
import { haversineKm } from "../../src/utils/geo";

const ORIGIN = { lat: 24.86, lng: 67.0 };
const DESTINATION = { lat: 24.87, lng: 67.01 };

interface Fixture {
  companyId: string;
  userId: string;
  driverId: string;
  vehicleId: string;
  tripId: string;
}

async function createFixture(options: {
  vehiclePosition?: { lat: number; lng: number } | null;
  tripStatus?: "SCHEDULED" | "IN_PROGRESS";
} = {}): Promise<Fixture> {
  const id = crypto.randomUUID();

  const company = await testPrisma.company.create({
    data: { name: `Simulation Company ${id}`, slug: `simulation-${id}` },
  });

  const driverUser = await testPrisma.user.create({
    data: {
      companyId: company.id,
      name: `Simulation Driver ${id}`,
      email: `sim-driver-${id}@example.com`,
      role: "DRIVER",
    },
  });

  const vehicle = await testPrisma.vehicle.create({
    data: {
      companyId: company.id,
      registrationNo: `SIM-${id}`,
      capacity: 20,
      currentLat:
        options.vehiclePosition === null
          ? null
          : options.vehiclePosition?.lat ?? ORIGIN.lat,
      currentLng:
        options.vehiclePosition === null
          ? null
          : options.vehiclePosition?.lng ?? ORIGIN.lng,
      lastLocationAt: options.vehiclePosition === null ? null : new Date(),
    },
  });

  const driver = await testPrisma.driver.create({
    data: {
      companyId: company.id,
      userId: driverUser.id,
      licenseNo: `SIM-LIC-${id}`,
    },
  });

  const trip = await testPrisma.trip.create({
    data: {
      companyId: company.id,
      driverId: driver.id,
      vehicleId: vehicle.id,
      origin: "Simulation Origin",
      destination: "Simulation Destination",
      originLat: ORIGIN.lat,
      originLng: ORIGIN.lng,
      destinationLat: DESTINATION.lat,
      destinationLng: DESTINATION.lng,
      departureAt: new Date(Date.now() - 60 * 60 * 1000),
      arrivalAt: new Date(Date.now() + 60 * 60 * 1000),
      status: options.tripStatus ?? "SCHEDULED",
    },
  });

  return {
    companyId: company.id,
    userId: driverUser.id,
    driverId: driver.id,
    vehicleId: vehicle.id,
    tripId: trip.id,
  };
}

async function cleanup(fixture: Fixture) {
  await testPrisma.trip.deleteMany({ where: { id: fixture.tripId } });
  await testPrisma.driver.deleteMany({ where: { id: fixture.driverId } });
  await testPrisma.vehicle.deleteMany({ where: { id: fixture.vehicleId } });
  await testPrisma.user.deleteMany({ where: { id: fixture.userId } });
  await testPrisma.company.deleteMany({ where: { id: fixture.companyId } });
}

function activeState(
  fixture: Fixture,
  overrides: Partial<SimulationState> = {}
): SimulationState {
  return {
    vehicleId: fixture.vehicleId,
    companyId: fixture.companyId,
    tripId: fixture.tripId,
    speedKmh: 60,
    active: true,
    runId: "run-1",
    startedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("Vehicle simulation", () => {
  afterAll(async () => {
    await testPrisma.$disconnect();
  });

  test("advances the vehicle toward the destination and starts the trip", async () => {
    const fixture = await createFixture();
    const store = createMemorySimulationStore();
    await store.set(fixture.vehicleId, activeState(fixture));

    try {
      const before = await testPrisma.vehicle.findUniqueOrThrow({
        where: { id: fixture.vehicleId },
      });

      const result = await advanceSimulation(
        {
          vehicleId: fixture.vehicleId,
          companyId: fixture.companyId,
          tripId: fixture.tripId,
          runId: "run-1",
        },
        { store, db: testPrisma }
      );

      expect(result).toEqual({
        status: "advanced",
        nextDelayMs: SIMULATION_TICK_MS,
      });

      const vehicle = await testPrisma.vehicle.findUniqueOrThrow({
        where: { id: fixture.vehicleId },
      });
      const trip = await testPrisma.trip.findUniqueOrThrow({
        where: { id: fixture.tripId },
      });

      expect(trip.status).toBe("IN_PROGRESS");
      expect(
        haversineKm(
          { lat: vehicle.currentLat!, lng: vehicle.currentLng! },
          DESTINATION
        )
      ).toBeLessThan(
        haversineKm(
          { lat: before.currentLat!, lng: before.currentLng! },
          DESTINATION
        )
      );
    } finally {
      await cleanup(fixture);
    }
  });

  test("seeds the vehicle at the trip origin when it has no position", async () => {
    const fixture = await createFixture({ vehiclePosition: null });
    const store = createMemorySimulationStore();
    await store.set(fixture.vehicleId, activeState(fixture));

    try {
      const result = await advanceSimulation(
        {
          vehicleId: fixture.vehicleId,
          companyId: fixture.companyId,
          tripId: fixture.tripId,
          runId: "run-1",
        },
        { store, db: testPrisma }
      );

      expect(result.status).toBe("advanced");

      const vehicle = await testPrisma.vehicle.findUniqueOrThrow({
        where: { id: fixture.vehicleId },
      });

      expect(vehicle.currentLat).not.toBeNull();
      expect(vehicle.currentLng).not.toBeNull();
    } finally {
      await cleanup(fixture);
    }
  });

  test("completes the trip when the vehicle reaches the destination", async () => {
    const fixture = await createFixture({
      vehiclePosition: DESTINATION,
      tripStatus: "IN_PROGRESS",
    });
    const store = createMemorySimulationStore();
    await store.set(fixture.vehicleId, activeState(fixture));

    try {
      const result = await advanceSimulation(
        {
          vehicleId: fixture.vehicleId,
          companyId: fixture.companyId,
          tripId: fixture.tripId,
          runId: "run-1",
        },
        { store, db: testPrisma }
      );

      expect(result).toEqual({ status: "arrived" });

      const trip = await testPrisma.trip.findUniqueOrThrow({
        where: { id: fixture.tripId },
      });
      const vehicle = await testPrisma.vehicle.findUniqueOrThrow({
        where: { id: fixture.vehicleId },
      });

      expect(trip.status).toBe("COMPLETED");
      expect(vehicle.currentLat).toBe(DESTINATION.lat);
      expect(vehicle.currentLng).toBe(DESTINATION.lng);
      expect(await store.get(fixture.vehicleId)).toBeNull();
    } finally {
      await cleanup(fixture);
    }
  });

  test("does nothing when no simulation is active", async () => {
    const fixture = await createFixture();
    const store = createMemorySimulationStore();

    try {
      const before = await testPrisma.vehicle.findUniqueOrThrow({
        where: { id: fixture.vehicleId },
      });

      const result = await advanceSimulation(
        {
          vehicleId: fixture.vehicleId,
          companyId: fixture.companyId,
          tripId: fixture.tripId,
          runId: "run-1",
        },
        { store, db: testPrisma }
      );

      expect(result).toEqual({ status: "stopped" });

      const after = await testPrisma.vehicle.findUniqueOrThrow({
        where: { id: fixture.vehicleId },
      });
      const trip = await testPrisma.trip.findUniqueOrThrow({
        where: { id: fixture.tripId },
      });

      expect(after.currentLat).toBe(before.currentLat);
      expect(after.currentLng).toBe(before.currentLng);
      expect(trip.status).toBe("SCHEDULED");
    } finally {
      await cleanup(fixture);
    }
  });

  test("ignores a step from a stale simulation run", async () => {
    const fixture = await createFixture();
    const store: SimulationStore = createMemorySimulationStore();
    await store.set(fixture.vehicleId, activeState(fixture, { runId: "run-2" }));

    try {
      const result = await advanceSimulation(
        {
          vehicleId: fixture.vehicleId,
          companyId: fixture.companyId,
          tripId: fixture.tripId,
          runId: "run-1",
        },
        { store, db: testPrisma }
      );

      expect(result).toEqual({ status: "stopped" });

      const trip = await testPrisma.trip.findUniqueOrThrow({
        where: { id: fixture.tripId },
      });

      expect(trip.status).toBe("SCHEDULED");
    } finally {
      await cleanup(fixture);
    }
  });

  test("stops and clears state when the trip belongs to another company", async () => {
    const fixture = await createFixture();
    const store = createMemorySimulationStore();
    await store.set(fixture.vehicleId, activeState(fixture));

    try {
      const result = await advanceSimulation(
        {
          vehicleId: fixture.vehicleId,
          companyId: crypto.randomUUID(),
          tripId: fixture.tripId,
          runId: "run-1",
        },
        { store, db: testPrisma }
      );

      expect(result).toEqual({ status: "stopped" });
      expect(await store.get(fixture.vehicleId)).toBeNull();
    } finally {
      await cleanup(fixture);
    }
  });
});
