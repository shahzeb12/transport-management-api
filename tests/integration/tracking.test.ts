import { afterAll, describe, expect, test } from "bun:test";

import { testPrisma } from "./test-database";
import { getFleetSnapshot, getMyRide } from "../../src/modules/tracking/tracking.service";

const suffix = () => crypto.randomUUID();

interface CompanyFixture {
  companyId: string;
  userIds: string[];
  vehicleId: string;
  driverId: string;
  tripId: string;
  passengerId: string;
  driverUserId: string;
}

async function cleanup(fixture: CompanyFixture) {
  await testPrisma.booking.deleteMany({ where: { tripId: fixture.tripId } });
  await testPrisma.trip.deleteMany({ where: { id: fixture.tripId } });
  await testPrisma.driver.deleteMany({ where: { id: fixture.driverId } });
  await testPrisma.vehicle.deleteMany({ where: { id: fixture.vehicleId } });
  await testPrisma.user.deleteMany({ where: { id: { in: fixture.userIds } } });
  await testPrisma.company.deleteMany({ where: { id: fixture.companyId } });
}

async function createFixture(options: {
  position?: { lat: number; lng: number };
  destination?: { lat: number; lng: number };
  arrivalAt?: Date;
  bookingStatus?: "PENDING" | "CONFIRMED" | "CANCELLED";
}): Promise<CompanyFixture> {
  const id = suffix();

  const company = await testPrisma.company.create({
    data: {
      name: `Tracking Company ${id}`,
      slug: `tracking-${id}`,
    },
  });

  const driverUser = await testPrisma.user.create({
    data: {
      companyId: company.id,
      name: `Driver User ${id}`,
      email: `driver-${id}@example.com`,
      role: "DRIVER",
    },
  });

  const passenger = await testPrisma.user.create({
    data: {
      companyId: company.id,
      name: `Passenger ${id}`,
      email: `passenger-${id}@example.com`,
      role: "PASSENGER",
    },
  });

  const vehicle = await testPrisma.vehicle.create({
    data: {
      companyId: company.id,
      registrationNo: `TRK-${id}`,
      capacity: 10,
      currentLat: options.position?.lat,
      currentLng: options.position?.lng,
      lastLocationAt: options.position ? new Date() : null,
    },
  });

  const driver = await testPrisma.driver.create({
    data: {
      companyId: company.id,
      userId: driverUser.id,
      licenseNo: `LIC-${id}`,
    },
  });

  const trip = await testPrisma.trip.create({
    data: {
      companyId: company.id,
      driverId: driver.id,
      vehicleId: vehicle.id,
      origin: "Origin City",
      destination: "Destination City",
      originLat: 24.86,
      originLng: 67.0,
      destinationLat: options.destination?.lat,
      destinationLng: options.destination?.lng,
      departureAt: new Date(Date.now() - 60 * 60 * 1000),
      arrivalAt:
        options.arrivalAt ?? new Date(Date.now() + 60 * 60 * 1000),
    },
  });

  await testPrisma.booking.create({
    data: {
      tripId: trip.id,
      passengerId: passenger.id,
      seats: 2,
      status: options.bookingStatus ?? "CONFIRMED",
    },
  });

  return {
    companyId: company.id,
    userIds: [driverUser.id, passenger.id],
    vehicleId: vehicle.id,
    driverId: driver.id,
    tripId: trip.id,
    passengerId: passenger.id,
    driverUserId: driverUser.id,
  };
}

describe("Tracking service", () => {
  afterAll(async () => {
    await testPrisma.$disconnect();
  });

  test("scopes the fleet snapshot to the requesting company", async () => {
    const fixtureA = await createFixture({});
    const fixtureB = await createFixture({});

    try {
      const snapshot = await getFleetSnapshot(fixtureA.companyId, testPrisma);

      expect(snapshot.vehicles).toHaveLength(1);
      expect(snapshot.vehicles[0]?.id).toBe(fixtureA.vehicleId);
    } finally {
      await cleanup(fixtureA);
      await cleanup(fixtureB);
    }
  });

  test("includes trip, driver and rider context with distance and ETA", async () => {
    const fixture = await createFixture({
      position: { lat: 24.86, lng: 67.0 },
      destination: { lat: 24.9, lng: 67.05 },
    });

    try {
      const snapshot = await getFleetSnapshot(fixture.companyId, testPrisma);
      const vehicle = snapshot.vehicles[0];
      const trip = vehicle?.activeTrip;

      expect(trip).not.toBeNull();
      expect(trip?.driver.name).toContain("Driver User");
      expect(trip?.passengerCount).toBe(1);
      expect(trip?.seatsBooked).toBe(2);
      expect(trip?.seatUtilization).toBeCloseTo(0.2, 5);
      expect(trip?.distanceRemainingKm).toBeGreaterThan(0);
      expect(trip?.etaMinutes).toBeGreaterThan(0);
      expect(trip?.destinationCoordinates).toEqual({ lat: 24.9, lng: 67.05 });
      expect(snapshot.summary.activeTrips).toBe(1);
    } finally {
      await cleanup(fixture);
    }
  });

  test("flags a trip as delayed when the ETA is past its arrival time", async () => {
    const fixture = await createFixture({
      position: { lat: 24.86, lng: 67.0 },
      destination: { lat: 30.0, lng: 70.0 },
      arrivalAt: new Date(Date.now() - 60 * 60 * 1000),
    });

    try {
      const snapshot = await getFleetSnapshot(fixture.companyId, testPrisma);

      expect(snapshot.vehicles[0]?.activeTrip?.delayed).toBe(true);
      expect(snapshot.summary.delayedTrips).toBe(1);
    } finally {
      await cleanup(fixture);
    }
  });

  test("returns the passenger's active ride", async () => {
    const fixture = await createFixture({
      position: { lat: 24.86, lng: 67.0 },
      destination: { lat: 24.9, lng: 67.05 },
    });

    try {
      const ride = await getMyRide(
        fixture.passengerId,
        fixture.companyId,
        testPrisma
      );

      expect(ride).not.toBeNull();
      expect(ride?.trip.id).toBe(fixture.tripId);
      expect(ride?.vehicle.id).toBe(fixture.vehicleId);
      expect(ride?.vehicle.position).toEqual({ lat: 24.86, lng: 67.0 });
      expect(ride?.seats).toBe(2);
      expect(ride?.trip.etaMinutes).toBeGreaterThan(0);
    } finally {
      await cleanup(fixture);
    }
  });

  test("returns null when the passenger has no active booking", async () => {
    const fixture = await createFixture({ bookingStatus: "CANCELLED" });

    try {
      const ride = await getMyRide(
        fixture.passengerId,
        fixture.companyId,
        testPrisma
      );

      expect(ride).toBeNull();
    } finally {
      await cleanup(fixture);
    }
  });

  test("does not expose another company's ride", async () => {
    const fixtureA = await createFixture({});
    const fixtureB = await createFixture({});

    try {
      const ride = await getMyRide(
        fixtureA.passengerId,
        fixtureB.companyId,
        testPrisma
      );

      expect(ride).toBeNull();
    } finally {
      await cleanup(fixtureA);
      await cleanup(fixtureB);
    }
  });

  test("returns an empty snapshot for a company with no vehicles", async () => {
    const snapshot = await getFleetSnapshot(crypto.randomUUID(), testPrisma);

    expect(snapshot.vehicles).toHaveLength(0);
    expect(snapshot.summary.totalVehicles).toBe(0);
  });
});
