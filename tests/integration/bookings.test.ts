import { afterAll, describe, expect, test } from "bun:test";
import { testPrisma } from "./test-database";
import { createBooking } from "../../src/modules/bookings/booking.service";
import { createDriver, getDriverById, getDrivers, updateDriver } from "../../src/modules/drivers/driver.service";
import {
  createVehicle,
  getVehicles,
  getVehicleById,
  updateVehicle,
} from "../../src/modules/vehicles/vehicle.service";

import {
  createTrip,
  getTrips,
  getTripById,
  updateTrip,
} from "../../src/modules/trips/trip.service";
import { ApiError } from "../../src/utils/api-error";

describe("PostgreSQL integration", () => {
  afterAll(async () => {
    await testPrisma.$disconnect();
  });

  test("rejects bookings when the passenger has no company", async () => {
    await expect(
      createBooking(
        "passenger-without-company",
        null,
        { tripId: "unused-trip-id", seats: 1 },
        testPrisma,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: "Passenger is not assigned to a company",
    });
  });

  test("rejects bookings for cancelled trips", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
    let tripId: string | undefined;

    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Cancelled Booking Company ${suffix}`,
          slug: `cancelled-booking-${suffix}`,
        },
      });
      companyId = company.id;

      const driver = await createDriver(
        { licenseNo: `CANCEL-BOOKING-${suffix}` },
        { companyId },
        testPrisma,
      );

      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `CANCEL-BOOKING-${suffix}`,
          capacity: 40,
        },
      });

      const departureAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const arrivalAt = new Date(departureAt.getTime() + 4 * 60 * 60 * 1000);

      const trip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt,
          arrivalAt,
        },
        { companyId },
        testPrisma,
      );
      tripId = trip.id;

      await updateTrip(
        trip.id,
        { status: "CANCELLED" },
        { companyId },
        testPrisma,
      );

      const passenger = await testPrisma.user.create({
        data: {
          companyId,
          name: "Cancelled Trip Passenger",
          email: `cancelled-passenger-${suffix}@example.test`,
          passwordHash: "test-hash",
        },
      });

      await expect(
        createBooking(
          passenger.id,
          companyId,
          { tripId, seats: 1 },
          testPrisma,
        ),
      ).rejects.toMatchObject({
        statusCode: 400,
        message: "Bookings are only allowed for scheduled trips",
      });
    } finally {
      if (companyId) {
        if (tripId) {
          await testPrisma.booking.deleteMany({ where: { tripId } });
          await testPrisma.trip.deleteMany({ where: { id: tripId } });
        }
        await testPrisma.user.deleteMany({
          where: { companyId, email: { contains: suffix } },
        });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  });

  test("prevents a passenger from creating duplicate active bookings", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
    let tripId: string | undefined;

    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Duplicate Booking Company ${suffix}`,
          slug: `duplicate-booking-${suffix}`,
        },
      });
      companyId = company.id;

      const driver = await createDriver(
        { licenseNo: `DUPLICATE-BOOKING-${suffix}` },
        { companyId },
        testPrisma,
      );

      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `DUPLICATE-BOOKING-${suffix}`,
          capacity: 40,
        },
      });

      const departureAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const arrivalAt = new Date(departureAt.getTime() + 4 * 60 * 60 * 1000);

      const trip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt,
          arrivalAt,
        },
        { companyId },
        testPrisma,
      );
      tripId = trip.id;

      const passenger = await testPrisma.user.create({
        data: {
          companyId,
          name: "Duplicate Booking Passenger",
          email: `duplicate-passenger-${suffix}@example.test`,
          passwordHash: "test-hash",
        },
      });

      const firstBooking = await createBooking(
        passenger.id,
        companyId,
        { tripId, seats: 1 },
        testPrisma,
      );

      expect(firstBooking.status).toBe("PENDING");

      await expect(
        createBooking(
          passenger.id,
          companyId,
          { tripId, seats: 1 },
          testPrisma,
        ),
      ).rejects.toMatchObject({
        statusCode: 409,
        message: "You already have an active booking for this trip",
      });
    } finally {
      if (companyId) {
        if (tripId) {
          await testPrisma.booking.deleteMany({ where: { tripId } });
          await testPrisma.trip.deleteMany({ where: { id: tripId } });
        }
        await testPrisma.user.deleteMany({
          where: { companyId, email: { contains: suffix } },
        });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  });

  test("rejects bookings when the trip vehicle is inactive", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
    let tripId: string | undefined;

    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Inactive Vehicle Company ${suffix}`,
          slug: `inactive-vehicle-${suffix}`,
        },
      });
      companyId = company.id;

      const driver = await createDriver(
        { licenseNo: `INACTIVE-VEHICLE-${suffix}` },
        { companyId },
        testPrisma,
      );

      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `INACTIVE-VEHICLE-${suffix}`,
          capacity: 40,
          isActive: true,
        },
      });

      const departureAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const arrivalAt = new Date(departureAt.getTime() + 4 * 60 * 60 * 1000);

      const trip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt,
          arrivalAt,
        },
        { companyId },
        testPrisma,
      );
      tripId = trip.id;
await testPrisma.vehicle.update({
  where: { id: vehicle.id },
  data: { isActive: false },
});

      const passenger = await testPrisma.user.create({
        data: {
          companyId,
          name: "Inactive Vehicle Passenger",
          email: `inactive-vehicle-passenger-${suffix}@example.test`,
          passwordHash: "test-hash",
        },
      });

      await expect(
        createBooking(
          passenger.id,
          companyId,
          { tripId, seats: 1 },
          testPrisma,
        ),
      ).rejects.toMatchObject({
        statusCode: 400,
        message: "Vehicle is not active",
      });
    } finally {
      if (companyId) {
        if (tripId) {
          await testPrisma.booking.deleteMany({ where: { tripId } });
          await testPrisma.trip.deleteMany({ where: { id: tripId } });
        }
        await testPrisma.user.deleteMany({
          where: { companyId, email: { contains: suffix } },
        });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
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
            arrivalAt: new Date("2026-12-17T03:59:05.135Z"),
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
    })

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
            arrivalAt: new Date("2026-12-17T04:59:05.180Z"),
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
    })
});
