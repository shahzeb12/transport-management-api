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

  test("prevents a company from updating another company's trip", async () => {
    const suffix = crypto.randomUUID();
    const companyIds: string[] = [];
  
    try {
      const companyA = await testPrisma.company.create({
        data: {
          name: `Trip Update Owner ${suffix}`,
          slug: `trip-update-owner-${suffix}`,
        },
      });
      companyIds.push(companyA.id);
  
      const companyB = await testPrisma.company.create({
        data: {
          name: `Trip Update Requester ${suffix}`,
          slug: `trip-update-requester-${suffix}`,
        },
      });
      companyIds.push(companyB.id);
  
      const driver = await createDriver(
        { licenseNo: `TRIP-UPDATE-${suffix}` },
        { companyId: companyA.id },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId: companyA.id,
          registrationNo: `TRIP-UPDATE-${suffix}`,
          capacity: 40,
        },
      });
  
      const trip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date("2027-05-01T08:00:00.000Z"),
          arrivalAt: new Date("2027-05-01T12:00:00.000Z"),
        },
        { companyId: companyA.id },
        testPrisma
      );
  
      await expect(
        updateTrip(
          trip.id,
          { destination: "Lahore" },
          { companyId: companyB.id },
          testPrisma
        )
      ).rejects.toMatchObject({
        statusCode: 404,
        message: "Trip not found",
      });
  
      const unchangedTrip = await testPrisma.trip.findUnique({
        where: { id: trip.id },
      });
  
      expect(unchangedTrip?.destination).toBe("Hyderabad");
      expect(unchangedTrip?.companyId).toBe(companyA.id);
    } finally {
      if (companyIds.length > 0) {
        await testPrisma.trip.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.vehicle.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.driver.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.company.deleteMany({
          where: { id: { in: companyIds } },
        });
      }
    }
  })

  test("creates a trip with an assigned driver and vehicle", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Trip Test Company ${suffix}`,
          slug: `trip-test-${suffix}`,
        },
      });
  
      companyId = company.id;
  
      const driver = await createDriver(
        {
          licenseNo: `TRIP-LICENSE-${suffix}`,
          licenseType: "Commercial",
        },
        { companyId },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `TRIP-VEHICLE-${suffix}`,
          capacity: 40,
        },
      });
  
      const trip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date("2027-01-01T08:00:00.000Z"),
          arrivalAt: new Date("2027-01-01T12:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      expect(trip.companyId).toBe(companyId);
      expect(trip.driverId).toBe(driver.id);
      expect(trip.vehicleId).toBe(vehicle.id);
      expect(trip.origin).toBe("Karachi");
      expect(trip.destination).toBe("Hyderabad");
      expect(trip.driver.id).toBe(driver.id);
      expect(trip.vehicle.id).toBe(vehicle.id);
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  })

  test("rejects completing a scheduled trip directly", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Trip Status Company ${suffix}`,
          slug: `trip-status-${suffix}`,
        },
      });
  
      companyId = company.id;
  
      const driver = await createDriver(
        { licenseNo: `STATUS-LICENSE-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `STATUS-VEHICLE-${suffix}`,
          capacity: 40,
        },
      });
  
      const trip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date("2027-01-01T08:00:00.000Z"),
          arrivalAt: new Date("2027-01-01T12:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      await expect(
        updateTrip(
          trip.id,
          { status: "COMPLETED" },
          { companyId },
          testPrisma
        )
      ).rejects.toMatchObject({
        statusCode: 400,
      });
  
      const unchangedTrip = await testPrisma.trip.findUnique({
        where: { id: trip.id },
      });
  
      expect(unchangedTrip?.status).toBe("SCHEDULED");
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  })

  test("allows a trip to move through its valid status lifecycle", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Trip Lifecycle Company ${suffix}`,
          slug: `trip-lifecycle-${suffix}`,
        },
      });
  
      companyId = company.id;
  
      const driver = await createDriver(
        { licenseNo: `LIFECYCLE-LICENSE-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `LIFECYCLE-VEHICLE-${suffix}`,
          capacity: 40,
        },
      });
  
      const trip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date("2027-01-01T08:00:00.000Z"),
          arrivalAt: new Date("2027-01-01T12:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      const startedTrip = await updateTrip(
        trip.id,
        { status: "IN_PROGRESS" },
        { companyId },
        testPrisma
      );
  
      expect(startedTrip.status).toBe("IN_PROGRESS");
  
      const completedTrip = await updateTrip(
        trip.id,
        { status: "COMPLETED" },
        { companyId },
        testPrisma
      );
  
      expect(completedTrip.status).toBe("COMPLETED");
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  })

  test("allows cancelling a scheduled trip", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Trip Cancellation Company ${suffix}`,
          slug: `trip-cancel-${suffix}`,
        },
      });
  
      companyId = company.id;
  
      const driver = await createDriver(
        { licenseNo: `CANCEL-LICENSE-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `CANCEL-VEHICLE-${suffix}`,
          capacity: 40,
        },
      });
  
      const trip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date("2027-01-01T08:00:00.000Z"),
          arrivalAt: new Date("2027-01-01T12:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      const cancelledTrip = await updateTrip(
        trip.id,
        { status: "CANCELLED" },
        { companyId },
        testPrisma
      );
  
      expect(cancelledTrip.status).toBe("CANCELLED");
  const replacementTrip = await createTrip(
    {
      driverId: driver.id,
      vehicleId: vehicle.id,
      origin: "Karachi",
      destination: "Lahore",
      departureAt: new Date("2027-01-01T08:00:00.000Z"),
      arrivalAt: new Date("2027-01-01T12:00:00.000Z"),
    },
    { companyId },
    testPrisma
  );
  
  expect(replacementTrip.status).toBe("SCHEDULED");
  
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  })

  test("returns only trips belonging to the requesting company", async () => {
    const suffix = crypto.randomUUID();
    const companyIds: string[] = [];
  
    try {
      const companyA = await testPrisma.company.create({
        data: {
          name: `Trip List Company A ${suffix}`,
          slug: `trip-list-a-${suffix}`,
        },
      });
      companyIds.push(companyA.id);
  
      const companyB = await testPrisma.company.create({
        data: {
          name: `Trip List Company B ${suffix}`,
          slug: `trip-list-b-${suffix}`,
        },
      });
      companyIds.push(companyB.id);
  
      for (const company of [companyA, companyB]) {
        const driver = await createDriver(
          { licenseNo: `TRIP-LIST-${suffix}-${company.id}` },
          { companyId: company.id },
          testPrisma
        );
  
        const vehicle = await testPrisma.vehicle.create({
          data: {
            companyId: company.id,
            registrationNo: `TRIP-LIST-${suffix}-${company.id}`,
            capacity: 40,
          },
        });
  
        await createTrip(
          {
            driverId: driver.id,
            vehicleId: vehicle.id,
            origin: "Karachi",
            destination: "Hyderabad",
            departureAt: new Date("2027-02-01T08:00:00.000Z"),
            arrivalAt: new Date("2027-02-01T12:00:00.000Z"),
          },
          { companyId: company.id },
          testPrisma
        );
      }
  
      const result = await getTrips(
        { page: 1, limit: 10 },
        { companyId: companyA.id },
        testPrisma
      );
  
      expect(result.trips).toHaveLength(1);
      expect(result.trips[0]?.companyId).toBe(companyA.id);
    } finally {
      if (companyIds.length > 0) {
        await testPrisma.trip.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.vehicle.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.driver.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.company.deleteMany({
          where: { id: { in: companyIds } },
        });
      }
    }
  })

  test("gets a trip by ID within the requesting company", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Trip Detail Company ${suffix}`,
          slug: `trip-detail-${suffix}`,
        },
      });
      companyId = company.id;
  
      const driver = await createDriver(
        { licenseNo: `TRIP-DETAIL-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `TRIP-DETAIL-${suffix}`,
          capacity: 40,
        },
      });
  
      const createdTrip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date("2027-03-01T08:00:00.000Z"),
          arrivalAt: new Date("2027-03-01T12:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      const result = await getTripById(
        createdTrip.id,
        { companyId },
        testPrisma
      );
  
      expect(result.id).toBe(createdTrip.id);
      expect(result.companyId).toBe(companyId);
      expect(result.driver.id).toBe(driver.id);
      expect(result.vehicle.id).toBe(vehicle.id);
      expect(result.bookings).toEqual([]);
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.delete({ where: { id: companyId } });
      }
    }
  })

  test("prevents a company from retrieving another company's trip", async () => {
    const suffix = crypto.randomUUID();
    const companyIds: string[] = [];
  
    try {
      const companyA = await testPrisma.company.create({
        data: {
          name: `Trip Owner Company ${suffix}`,
          slug: `trip-owner-${suffix}`,
        },
      });
      companyIds.push(companyA.id);
  
      const companyB = await testPrisma.company.create({
        data: {
          name: `Trip Requesting Company ${suffix}`,
          slug: `trip-requester-${suffix}`,
        },
      });
      companyIds.push(companyB.id);
  
      const driver = await createDriver(
        { licenseNo: `TRIP-OWNER-${suffix}` },
        { companyId: companyA.id },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId: companyA.id,
          registrationNo: `TRIP-OWNER-${suffix}`,
          capacity: 40,
        },
      });
  
      const trip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date("2027-04-01T08:00:00.000Z"),
          arrivalAt: new Date("2027-04-01T12:00:00.000Z"),
        },
        { companyId: companyA.id },
        testPrisma
      );
  
      await expect(
        getTripById(trip.id, { companyId: companyB.id }, testPrisma)
      ).rejects.toMatchObject({
        statusCode: 404,
        message: "Trip not found",
      });
    } finally {
      if (companyIds.length > 0) {
        await testPrisma.trip.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.vehicle.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.driver.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.company.deleteMany({
          where: { id: { in: companyIds } },
        });
      }
    }
  })

  test("rejects updating a trip to an overlapping driver schedule", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Update Driver Overlap ${suffix}`,
          slug: `update-driver-overlap-${suffix}`,
        },
      });
      companyId = company.id;
  
      const driver = await createDriver(
        { licenseNo: `UPDATE-OVERLAP-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const vehicleA = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `UPDATE-OVERLAP-A-${suffix}`,
          capacity: 40,
        },
      });
  
      const vehicleB = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `UPDATE-OVERLAP-B-${suffix}`,
          capacity: 40,
        },
      });
  
      const existingTrip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicleA.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date("2027-05-01T08:00:00.000Z"),
          arrivalAt: new Date("2027-05-01T12:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      const tripToUpdate = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicleB.id,
          origin: "Karachi",
          destination: "Sukkur",
          departureAt: new Date("2027-05-01T13:00:00.000Z"),
          arrivalAt: new Date("2027-05-01T17:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      await expect(
        updateTrip(
          tripToUpdate.id,
          {
            departureAt: new Date("2027-05-01T10:00:00.000Z"),
            arrivalAt: new Date("2027-05-01T14:00:00.000Z"),
          },
          { companyId },
          testPrisma
        )
      ).rejects.toHaveProperty("statusCode", 409);
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.delete({ where: { id: companyId } });
      }
    }
  })

  test("rejects updating a trip to an overlapping vehicle schedule", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Update Vehicle Overlap ${suffix}`,
          slug: `update-vehicle-overlap-${suffix}`,
        },
      });
      companyId = company.id;
  
      const driverA = await createDriver(
        { licenseNo: `UPDATE-VEHICLE-A-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const driverB = await createDriver(
        { licenseNo: `UPDATE-VEHICLE-B-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `UPDATE-VEHICLE-${suffix}`,
          capacity: 40,
        },
      });
  
      await createTrip(
        {
          driverId: driverA.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date("2027-06-01T08:00:00.000Z"),
          arrivalAt: new Date("2027-06-01T12:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      const tripToUpdate = await createTrip(
        {
          driverId: driverB.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Sukkur",
          departureAt: new Date("2027-06-01T13:00:00.000Z"),
          arrivalAt: new Date("2027-06-01T17:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      await expect(
        updateTrip(
          tripToUpdate.id,
          {
            departureAt: new Date("2027-06-01T10:00:00.000Z"),
            arrivalAt: new Date("2027-06-01T14:00:00.000Z"),
          },
          { companyId },
          testPrisma
        )
      ).rejects.toHaveProperty("statusCode", 409);
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.delete({ where: { id: companyId } });
      }
    }
  })

  test("rejects overlapping trips for the same driver", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Driver Overlap Company ${suffix}`,
          slug: `driver-overlap-${suffix}`,
        },
      });
      companyId = company.id;
  
      const driver = await createDriver(
        { licenseNo: `OVERLAP-DRIVER-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const vehicleA = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `OVERLAP-A-${suffix}`,
          capacity: 40,
        },
      });
  
      const vehicleB = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `OVERLAP-B-${suffix}`,
          capacity: 40,
        },
      });
  
      const departureAt = new Date("2027-03-01T08:00:00.000Z");
      const arrivalAt = new Date("2027-03-01T12:00:00.000Z");
  
      await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicleA.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt,
          arrivalAt,
        },
        { companyId },
        testPrisma
      );
  
      await expect(
        createTrip(
          {
            driverId: driver.id,
            vehicleId: vehicleB.id,
            origin: "Karachi",
            destination: "Sukkur",
            departureAt: new Date("2027-03-01T10:00:00.000Z"),
            arrivalAt: new Date("2027-03-01T14:00:00.000Z"),
          },
          { companyId },
          testPrisma
        )
      ).rejects.toHaveProperty("statusCode", 409);
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  })

  test("rejects overlapping trips for the same vehicle", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Vehicle Overlap Company ${suffix}`,
          slug: `vehicle-overlap-${suffix}`,
        },
      });
      companyId = company.id;
  
      const driverA = await createDriver(
        { licenseNo: `VEHICLE-OVERLAP-A-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const driverB = await createDriver(
        { licenseNo: `VEHICLE-OVERLAP-B-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `VEHICLE-OVERLAP-${suffix}`,
          capacity: 40,
        },
      });
  
      await createTrip(
        {
          driverId: driverA.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date("2027-04-01T08:00:00.000Z"),
          arrivalAt: new Date("2027-04-01T12:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      await expect(
        createTrip(
          {
            driverId: driverB.id,
            vehicleId: vehicle.id,
            origin: "Karachi",
            destination: "Sukkur",
            departureAt: new Date("2027-04-01T10:00:00.000Z"),
            arrivalAt: new Date("2027-04-01T14:00:00.000Z"),
          },
          { companyId },
          testPrisma
        )
      ).rejects.toHaveProperty("statusCode", 409);
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  })

  test("rejects creating a trip with an unavailable driver", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Unavailable Driver Company ${suffix}`,
          slug: `unavailable-driver-${suffix}`,
        },
      });
  
      companyId = company.id;
  
      const driver = await testPrisma.driver.create({
        data: {
          companyId,
          licenseNo: `UNAVAILABLE-${suffix}`,
          isAvailable: false,
        },
      });
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `AVAILABLE-VEHICLE-${suffix}`,
          capacity: 40,
        },
      });
  
      await expect(
    createTrip(
      {
        driverId: driver.id,
        vehicleId: vehicle.id,
        origin: "Karachi",
        destination: "Hyderabad",
        departureAt: new Date("2027-02-03T08:00:00.000Z"),
        arrivalAt: new Date("2027-02-03T12:00:00.000Z"),
      },
      { companyId },
      testPrisma
    )
  ).rejects.toHaveProperty("statusCode", 409);
  
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  })

  test("rejects creating a trip with an inactive vehicle", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Inactive Vehicle Company ${suffix}`,
          slug: `inactive-vehicle-${suffix}`,
        },
      });
      companyId = company.id;
  
      const driver = await createDriver(
        { licenseNo: `INACTIVE-VEHICLE-LICENSE-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `INACTIVE-VEHICLE-${suffix}`,
          capacity: 40,
          isActive: false,
        },
      });
  
      await expect(
        createTrip(
          {
            driverId: driver.id,
            vehicleId: vehicle.id,
            origin: "Karachi",
            destination: "Hyderabad",
            departureAt: new Date("2027-01-01T08:00:00.000Z"),
            arrivalAt: new Date("2027-01-01T12:00:00.000Z"),
          },
          { companyId },
          testPrisma
        )
      ).rejects.toHaveProperty("statusCode", 400);
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  })

  test("rejects creating a trip with another company's vehicle", async () => {
    const suffix = crypto.randomUUID();
    const companyIds: string[] = [];
  
    try {
      const companyA = await testPrisma.company.create({
        data: {
          name: `Trip Vehicle Company A ${suffix}`,
          slug: `trip-vehicle-a-${suffix}`,
        },
      });
      companyIds.push(companyA.id);
  
      const companyB = await testPrisma.company.create({
        data: {
          name: `Trip Vehicle Company B ${suffix}`,
          slug: `trip-vehicle-b-${suffix}`,
        },
      });
      companyIds.push(companyB.id);
  
      const driver = await createDriver(
        {
          licenseNo: `VEHICLE-LICENSE-${suffix}`,
          licenseType: "Commercial",
        },
        { companyId: companyA.id },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId: companyB.id,
          registrationNo: `CROSS-VEHICLE-${suffix}`,
          capacity: 40,
        },
      });
  
      await expect(
        createTrip(
          {
            driverId: driver.id,
            vehicleId: vehicle.id,
            origin: "Karachi",
            destination: "Hyderabad",
            departureAt: new Date("2027-02-02T08:00:00.000Z"),
            arrivalAt: new Date("2027-02-02T12:00:00.000Z"),
          },
          { companyId: companyA.id },
          testPrisma
        )
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    } finally {
      if (companyIds.length > 0) {
        await testPrisma.trip.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.vehicle.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.driver.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.company.deleteMany({
          where: { id: { in: companyIds } },
        });
      }
    }
  })

  test("allows back-to-back trips for the same driver and vehicle", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Back To Back Company ${suffix}`,
          slug: `back-to-back-${suffix}`,
        },
      });
      companyId = company.id;
  
      const driver = await createDriver(
        { licenseNo: `BACK-TO-BACK-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `BACK-TO-BACK-${suffix}`,
          capacity: 40,
        },
      });
  
      await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Karachi",
          destination: "Hyderabad",
          departureAt: new Date("2027-05-01T08:00:00.000Z"),
          arrivalAt: new Date("2027-05-01T12:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      const secondTrip = await createTrip(
        {
          driverId: driver.id,
          vehicleId: vehicle.id,
          origin: "Hyderabad",
          destination: "Sukkur",
          departureAt: new Date("2027-05-01T12:00:00.000Z"),
          arrivalAt: new Date("2027-05-01T16:00:00.000Z"),
        },
        { companyId },
        testPrisma
      );
  
      expect(secondTrip.driverId).toBe(driver.id);
      expect(secondTrip.vehicleId).toBe(vehicle.id);
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  })

  test("prevents concurrent trips from assigning the same driver and vehicle", async () => {
    const suffix = crypto.randomUUID();
    let companyId: string | undefined;
  
    try {
      const company = await testPrisma.company.create({
        data: {
          name: `Concurrent Trip Company ${suffix}`,
          slug: `concurrent-trip-${suffix}`,
        },
      });
      companyId = company.id;
  
      const driver = await createDriver(
        { licenseNo: `CONCURRENT-TRIP-${suffix}` },
        { companyId },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId,
          registrationNo: `CONCURRENT-TRIP-${suffix}`,
          capacity: 40,
        },
      });
  
      const createInput = {
        driverId: driver.id,
        vehicleId: vehicle.id,
        origin: "Karachi",
        destination: "Hyderabad",
        departureAt: new Date("2027-06-01T08:00:00.000Z"),
        arrivalAt: new Date("2027-06-01T12:00:00.000Z"),
      };
  
      const results = await Promise.allSettled([
        createTrip(createInput, { companyId }, testPrisma),
        createTrip(createInput, { companyId }, testPrisma),
      ]);
  
      const successful = results.filter(
        (result) => result.status === "fulfilled"
      );
  
      const rejected = results.filter(
        (result) => result.status === "rejected"
      );
  
      expect(successful).toHaveLength(1);
      expect(rejected).toHaveLength(1);
  
      if (rejected[0].status === "rejected") {
        expect(rejected[0].reason.statusCode).toBe(409);
      }
    } finally {
      if (companyId) {
        await testPrisma.trip.deleteMany({ where: { companyId } });
        await testPrisma.vehicle.deleteMany({ where: { companyId } });
        await testPrisma.driver.deleteMany({ where: { companyId } });
        await testPrisma.company.deleteMany({ where: { id: companyId } });
      }
    }
  })

  test("rejects creating a trip with another company's driver", async () => {
    const suffix = crypto.randomUUID();
    const companyIds: string[] = [];
  
    try {
      const companyA = await testPrisma.company.create({
        data: {
          name: `Trip Company A ${suffix}`,
          slug: `trip-a-${suffix}`,
        },
      });
      companyIds.push(companyA.id);
  
      const companyB = await testPrisma.company.create({
        data: {
          name: `Trip Company B ${suffix}`,
          slug: `trip-b-${suffix}`,
        },
      });
      companyIds.push(companyB.id);
  
      const driver = await createDriver(
        {
          licenseNo: `CROSS-LICENSE-${suffix}`,
          licenseType: "Commercial",
        },
        { companyId: companyB.id },
        testPrisma
      );
  
      const vehicle = await testPrisma.vehicle.create({
        data: {
          companyId: companyA.id,
          registrationNo: `CROSS-VEHICLE-${suffix}`,
          capacity: 40,
        },
      });
  
      await expect(
        createTrip(
          {
            driverId: driver.id,
            vehicleId: vehicle.id,
            origin: "Karachi",
            destination: "Hyderabad",
            departureAt: new Date("2027-02-01T08:00:00.000Z"),
            arrivalAt: new Date("2027-02-01T12:00:00.000Z"),
          },
          { companyId: companyA.id },
          testPrisma
        )
      ).rejects.toMatchObject({
        statusCode: 404,
      });
    } finally {
      if (companyIds.length > 0) {
        await testPrisma.trip.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.vehicle.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.driver.deleteMany({
          where: { companyId: { in: companyIds } },
        });
        await testPrisma.company.deleteMany({
          where: { id: { in: companyIds } },
        });
      }
    }
  })
});
