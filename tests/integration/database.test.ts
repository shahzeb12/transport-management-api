import { afterAll, describe, expect, test } from "bun:test";
import { testPrisma } from "./test-database";
import { createBooking } from "../../src/modules/bookings/booking.service";
import { ApiError } from "../../src/utils/api-error";

describe("PostgreSQL integration", () => {
  afterAll(async () => {
    await testPrisma.$disconnect();
  });

  test("connects to the test database", async () => {
    const result = await testPrisma.$queryRaw<
      { database: string }[]
    >`SELECT current_database() AS database`;

    expect(result[0]?.database).toBe("transport_test_db");
  });
  test("allows the same registration number across different companies", async () => {
  const suffix = crypto.randomUUID();
  const companyIds: string[] = [];

  try {
    const companyA = await testPrisma.company.create({
      data: {
        name: `Integration Company A ${suffix}`,
        slug: `integration-a-${suffix}`,
      },
    });
    companyIds.push(companyA.id);

    const companyB = await testPrisma.company.create({
      data: {
        name: `Integration Company B ${suffix}`,
        slug: `integration-b-${suffix}`,
      },
    });
    companyIds.push(companyB.id);

    await testPrisma.vehicle.createMany({
      data: companyIds.map((companyId) => ({
        companyId,
        registrationNo: "TEST-123",
        capacity: 40,
      })),
    });

    const vehicles = await testPrisma.vehicle.findMany({
      where: {
        companyId: { in: companyIds },
        registrationNo: "TEST-123",
      },
    });

    expect(vehicles).toHaveLength(2);
    expect(new Set(vehicles.map((vehicle) => vehicle.companyId)).size).toBe(2);
  } finally {
    if (companyIds.length > 0) {
      await testPrisma.vehicle.deleteMany({
        where: { companyId: { in: companyIds } },
      });

      await testPrisma.company.deleteMany({
        where: { id: { in: companyIds } },
      });
    }
  }
});

  test("rejects bookings that exceed trip capacity", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
    let tripId: string | undefined;

    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Booking Test Company ${suffix}`,
          slug: `booking-test-${suffix}`,
        },
      });
      companyId = company.id;

      const driver = await testPrisma.driver.create({
        data: {
          companyId,
          licenseNo: `LICENSE-${suffix}`,
        },
      });

      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `BOOK-${suffix}`,
          capacity: 2,
        },
      });

      const trip = await testPrisma.trip.create({
        data: {
          companyId,
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
      tripId = trip.id;

      const passengerA = await testPrisma.user.create({
        data: {
          companyId,
          name: "Passenger A",
          email: `passenger-a-${suffix}@example.test`,
          passwordHash: "test-hash",
        },
      });

      const passengerB = await testPrisma.user.create({
        data: {
          companyId,
          name: "Passenger B",
          email: `passenger-b-${suffix}@example.test`,
          passwordHash: "test-hash",
        },
      });

      const booking = await createBooking(
        passengerA.id,
        companyId,
        { tripId, seats: 2 },
        testPrisma,
      );

      expect(booking.seats).toBe(2);

      let error: unknown;

      try {
        await createBooking(
          passengerB.id,
          companyId,
          { tripId, seats: 1 },
          testPrisma,
        );
      } catch (caught) {
        error = caught;
      }

      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(409);
    } finally {
      if (companyId) {
        if (tripId) {
          await testPrisma.booking.deleteMany({ where: { tripId } });
        }

        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.user.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  });
    test("prevents concurrent bookings from exceeding trip capacity", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
    let tripId: string | undefined;

    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Concurrency Test Company ${suffix}`,
          slug: `concurrency-test-${suffix}`,
        },
      });
      companyId = company.id;

      const driver = await testPrisma.driver.create({
        data: {
          companyId,
          licenseNo: `CONCURRENT-${suffix}`,
        },
      });

      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `CONCURRENT-${suffix}`,
          capacity: 1,
        },
      });

      const trip = await testPrisma.trip.create({
        data: {
          companyId,
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Lahore",
          departureAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
      tripId = trip.id;

      const passengerA = await testPrisma.user.create({
        data: {
          companyId,
          name: "Concurrent Passenger A",
          email: `concurrent-a-${suffix}@example.test`,
          passwordHash: "test-hash",
        },
      });

      const passengerB = await testPrisma.user.create({
        data: {
          companyId,
          name: "Concurrent Passenger B",
          email: `concurrent-b-${suffix}@example.test`,
          passwordHash: "test-hash",
        },
      });

      const results = await Promise.allSettled([
        createBooking(
          passengerA.id,
          companyId,
          { tripId, seats: 1 },
          testPrisma,
        ),
        createBooking(
          passengerB.id,
          companyId,
          { tripId, seats: 1 },
          testPrisma,
        ),
      ]);

      const successfulBookings = results.filter(
        (result) => result.status === "fulfilled",
      );

      const rejectedBookings = results.filter(
        (result) => result.status === "rejected",
      );

      expect(successfulBookings).toHaveLength(1);
      expect(rejectedBookings).toHaveLength(1);

      if (rejectedBookings[0]?.status === "rejected") {
        expect(rejectedBookings[0].reason).toBeInstanceOf(ApiError);
        expect(rejectedBookings[0].reason.statusCode).toBe(409);
      }

      const bookings = await testPrisma.booking.findMany({
        where: { tripId },
      });

      expect(bookings).toHaveLength(1);
      expect(bookings.reduce((total, booking) => total + booking.seats, 0))
        .toBe(1);
    } finally {
      if (companyId) {
        if (tripId) {
          await testPrisma.booking.deleteMany({ where: { tripId } });
        }

        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.user.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  });
});