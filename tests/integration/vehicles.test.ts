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
  })

  test("lists only vehicles belonging to the current user's company", async () => {
    const suffix = crypto.randomUUID();
    const companyA = await testPrisma.company.create({
      data: {
        name: `Vehicle Company A ${suffix}`,
        slug: `vehicle-a-${suffix}`,
      },
    });
    const companyB = await testPrisma.company.create({
      data: {
        name: `Vehicle Company B ${suffix}`,
        slug: `vehicle-b-${suffix}`,
      },
    });
  
    try {
      await testPrisma.vehicle.createMany({
        data: [
          {
            companyId: companyA.id,
            registrationNo: `A-${suffix}`,
            capacity: 40,
          },
          {
            companyId: companyB.id,
            registrationNo: `B-${suffix}`,
            capacity: 30,
          },
        ],
      });
  
      const result = await getVehicles(
        { page: 1, limit: 10 },
        { companyId: companyA.id },
        testPrisma
      );
  
      expect(result.vehicles).toHaveLength(1);
      expect(result.vehicles[0]?.companyId).toBe(companyA.id);
      expect(result.vehicles[0]?.registrationNo).toBe(`A-${suffix}`);
    } finally {
      await testPrisma.vehicle.deleteMany({
        where: { companyId: { in: [companyA.id, companyB.id] } },
      });
      await testPrisma.company.deleteMany({
        where: { id: { in: [companyA.id, companyB.id] } },
      });
    }
  })

  test("rejects vehicle listing when the user has no company", async () => {
    try {
      await getVehicles(
        { page: 1, limit: 10 },
        { companyId: null },
        testPrisma
      );
      throw new Error("Expected vehicle listing to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(403);
    }
  })

  test("creates a vehicle for the correct company", async () => {
    const suffix = crypto.randomUUID();
    const company = await testPrisma.company.create({
      data: {
        name: `Create Vehicle Company ${suffix}`,
        slug: `create-vehicle-${suffix}`,
      },
    });
  
    try {
      const vehicle = await createVehicle(
        {
          registrationNo: `CREATE-${suffix}`,
          make: "Toyota",
          model: "Coaster",
          year: 2024,
          capacity: 30,
        },
        { companyId: company.id },
        testPrisma
      );
  
      expect(vehicle.companyId).toBe(company.id);
      expect(vehicle.registrationNo).toBe(`CREATE-${suffix}`);
      expect(vehicle.capacity).toBe(30);
    } finally {
      await testPrisma.vehicle.deleteMany({
        where: { companyId: company.id },
      });
      await testPrisma.company.delete({
        where: { id: company.id },
      });
    }
  })

  test("rejects duplicate vehicle registration numbers within the same company", async () => {
    const suffix = crypto.randomUUID();
    const company = await testPrisma.company.create({
      data: {
        name: `Duplicate Vehicle Company ${suffix}`,
        slug: `duplicate-vehicle-${suffix}`,
      },
    });
  
    try {
      await createVehicle(
        { registrationNo: `DUP-${suffix}`, capacity: 30 },
        { companyId: company.id },
        testPrisma
      );
  
      try {
        await createVehicle(
          { registrationNo: `DUP-${suffix}`, capacity: 40 },
          { companyId: company.id },
          testPrisma
        );
        throw new Error("Expected duplicate vehicle creation to fail");
      } catch (error) {
        expect(error).toBeInstanceOf(ApiError);
        expect((error as ApiError).statusCode).toBe(409);
      }
    } finally {
      await testPrisma.vehicle.deleteMany({
        where: { companyId: company.id },
      });
      await testPrisma.company.delete({
        where: { id: company.id },
      });
    }
  })

  test("updates vehicle details", async () => {
    const suffix = crypto.randomUUID();
    const company = await testPrisma.company.create({
      data: {
        name: `Update Vehicle Company ${suffix}`,
        slug: `update-vehicle-${suffix}`,
      },
    });
  
    try {
      const vehicle = await createVehicle(
        { registrationNo: `OLD-${suffix}`, capacity: 30 },
        { companyId: company.id },
        testPrisma
      );
  
      const updatedVehicle = await updateVehicle(
        vehicle.id,
        {
          registrationNo: `NEW-${suffix}`,
          capacity: 40,
          make: "Toyota",
          model: "Coaster",
        },
        { companyId: company.id },
        testPrisma
      );
  
      expect(updatedVehicle.registrationNo).toBe(`NEW-${suffix}`);
      expect(updatedVehicle.capacity).toBe(40);
      expect(updatedVehicle.make).toBe("Toyota");
      expect(updatedVehicle.model).toBe("Coaster");
      expect(updatedVehicle.companyId).toBe(company.id);
    } finally {
      await testPrisma.vehicle.deleteMany({
        where: { companyId: company.id },
      });
      await testPrisma.company.delete({
        where: { id: company.id },
      });
    }
  })

  test("prevents a company from updating another company's vehicle", async () => {
    const suffix = crypto.randomUUID();
  
    const companyA = await testPrisma.company.create({
      data: {
        name: `Vehicle Owner ${suffix}`,
        slug: `vehicle-owner-${suffix}`,
      },
    });
  
    const companyB = await testPrisma.company.create({
      data: {
        name: `Vehicle Other ${suffix}`,
        slug: `vehicle-other-${suffix}`,
      },
    });
  
    try {
      const vehicle = await createVehicle(
        { registrationNo: `OWNER-${suffix}`, capacity: 30 },
        { companyId: companyA.id },
        testPrisma
      );
  
      try {
        await updateVehicle(
          vehicle.id,
          { capacity: 50 },
          { companyId: companyB.id },
          testPrisma
        );
        throw new Error("Expected cross-company vehicle update to fail");
      } catch (error) {
        expect(error).toBeInstanceOf(ApiError);
        expect((error as ApiError).statusCode).toBe(404);
      }
  
      const unchangedVehicle = await testPrisma.vehicle.findUnique({
        where: { id: vehicle.id },
      });
  
      expect(unchangedVehicle?.capacity).toBe(30);
    } finally {
      await testPrisma.vehicle.deleteMany({
        where: { companyId: { in: [companyA.id, companyB.id] } },
      });
      await testPrisma.company.deleteMany({
        where: { id: { in: [companyA.id, companyB.id] } },
      });
    }
  })

  test("rejects updating a vehicle to an existing registration number", async () => {
    const suffix = crypto.randomUUID();
    const company = await testPrisma.company.create({
      data: {
        name: `Duplicate Update Company ${suffix}`,
        slug: `duplicate-update-${suffix}`,
      },
    });
  
    try {
      const firstVehicle = await createVehicle(
        { registrationNo: `FIRST-${suffix}`, capacity: 30 },
        { companyId: company.id },
        testPrisma
      );
  
      await createVehicle(
        { registrationNo: `SECOND-${suffix}`, capacity: 40 },
        { companyId: company.id },
        testPrisma
      );
  
      try {
        await updateVehicle(
          firstVehicle.id,
          { registrationNo: `SECOND-${suffix}` },
          { companyId: company.id },
          testPrisma
        );
        throw new Error("Expected duplicate registration update to fail");
      } catch (error) {
        expect(error).toBeInstanceOf(ApiError);
        expect((error as ApiError).statusCode).toBe(409);
      }
  
      const unchangedVehicle = await testPrisma.vehicle.findUnique({
        where: { id: firstVehicle.id },
      });
  
      expect(unchangedVehicle?.registrationNo).toBe(`FIRST-${suffix}`);
    } finally {
      await testPrisma.vehicle.deleteMany({
        where: { companyId: company.id },
      });
      await testPrisma.company.delete({
        where: { id: company.id },
      });
    }
  })

  test("gets a vehicle by ID within the requesting company", async () => {
    const suffix = crypto.randomUUID();
    const company = await testPrisma.company.create({
      data: {
        name: `Vehicle Detail Company ${suffix}`,
        slug: `vehicle-detail-${suffix}`,
      },
    });
  
    try {
      const vehicle = await createVehicle(
        { registrationNo: `DETAIL-${suffix}`, capacity: 35 },
        { companyId: company.id },
        testPrisma
      );
  
      const result = await getVehicleById(
        vehicle.id,
        { companyId: company.id },
        testPrisma
      );
  
      expect(result.id).toBe(vehicle.id);
      expect(result.companyId).toBe(company.id);
      expect(result.registrationNo).toBe(`DETAIL-${suffix}`);
      expect(result.capacity).toBe(35);
    } finally {
      await testPrisma.vehicle.deleteMany({
        where: { companyId: company.id },
      });
      await testPrisma.company.delete({
        where: { id: company.id },
      });
    }
  })

  test("prevents a company from retrieving another company's vehicle", async () => {
    const suffix = crypto.randomUUID();
  
    const companyA = await testPrisma.company.create({
      data: {
        name: `Vehicle Detail Owner ${suffix}`,
        slug: `vehicle-detail-owner-${suffix}`,
      },
    });
  
    const companyB = await testPrisma.company.create({
      data: {
        name: `Vehicle Detail Other ${suffix}`,
        slug: `vehicle-detail-other-${suffix}`,
      },
    });
  
    try {
      const vehicle = await createVehicle(
        { registrationNo: `PRIVATE-${suffix}`, capacity: 30 },
        { companyId: companyA.id },
        testPrisma
      );
  
      try {
        await getVehicleById(
          vehicle.id,
          { companyId: companyB.id },
          testPrisma
        );
        throw new Error("Expected cross-company vehicle retrieval to fail");
      } catch (error) {
        expect(error).toBeInstanceOf(ApiError);
        expect((error as ApiError).statusCode).toBe(404);
      }
    } finally {
      await testPrisma.vehicle.deleteMany({
        where: { companyId: { in: [companyA.id, companyB.id] } },
      });
      await testPrisma.company.deleteMany({
        where: { id: { in: [companyA.id, companyB.id] } },
      });
    }
  })

  test("rejects vehicle detail retrieval when the user has no company", async () => {
    try {
      await getVehicleById(
        crypto.randomUUID(),
        { companyId: null },
        testPrisma
      );
      throw new Error("Expected vehicle detail retrieval to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(403);
    }
  })

  test("filters vehicles by search term and active status", async () => {
    const suffix = crypto.randomUUID();
  
    const company = await testPrisma.company.create({
      data: {
        name: `Vehicle Filter ${suffix}`,
        slug: `vehicle-filter-${suffix}`,
      },
    });
  
    try {
      await testPrisma.vehicle.createMany({
        data: [
          {
            companyId: company.id,
            registrationNo: `BUS-${suffix}`,
            make: "Toyota",
            model: "Coaster",
            capacity: 30,
            isActive: true,
          },
          {
            companyId: company.id,
            registrationNo: `TRUCK-${suffix}`,
            make: "Volvo",
            model: "FM",
            capacity: 20,
            isActive: false,
          },
        ],
      });
  
      const searchResult = await getVehicles(
        { page: 1, limit: 10, search: `BUS-${suffix}` },
        { companyId: company.id },
        testPrisma
      );
  
      expect(searchResult.vehicles).toHaveLength(1);
      expect(searchResult.vehicles[0]?.registrationNo).toBe(`BUS-${suffix}`);
  
      const activeResult = await getVehicles(
        { page: 1, limit: 10, isActive: true },
        { companyId: company.id },
        testPrisma
      );
  
      expect(activeResult.vehicles).toHaveLength(1);
      expect(activeResult.vehicles[0]?.isActive).toBe(true);
    } finally {
      await testPrisma.vehicle.deleteMany({
        where: { companyId: company.id },
      });
      await testPrisma.company.deleteMany({
        where: { id: company.id },
      });
    }
  })
});
