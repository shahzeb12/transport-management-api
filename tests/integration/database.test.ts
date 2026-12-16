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
});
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
});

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
});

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
});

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
});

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
});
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
});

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
});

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
});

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
});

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
  });
test("creates a driver for the correct company", async () => {
  const suffix = crypto.randomUUID();
  let companyId: string | undefined;

  try {
    const company = await testPrisma.company.create({
      data: {
        name: `Driver Test Company ${suffix}`,
        slug: `driver-test-${suffix}`,
      },
    });

    companyId = company.id;

    const driver = await createDriver(
      {
        licenseNo: `LICENSE-${suffix}`,
        licenseType: "Commercial",
      },
      { companyId },
      testPrisma
    );

    expect(driver.companyId).toBe(companyId);
    expect(driver.licenseNo).toBe(`LICENSE-${suffix}`);
    expect(driver.licenseType).toBe("Commercial");
  } finally {
    if (companyId) {
      await testPrisma.driver.deleteMany({ where: { companyId } });
      await testPrisma.company.deleteMany({ where: { id: companyId } });
    }
  }
});

test("rejects duplicate driver license numbers within the same company", async () => {
  const suffix = crypto.randomUUID();
  let companyId: string | undefined;

  try {
    const company = await testPrisma.company.create({
      data: {
        name: `Duplicate Driver Test ${suffix}`,
        slug: `duplicate-driver-${suffix}`,
      },
    });

    companyId = company.id;

    const input = {
      licenseNo: `LICENSE-${suffix}`,
    };

    await createDriver(input, { companyId }, testPrisma);

    try {
      await createDriver(input, { companyId }, testPrisma);
      throw new Error("Expected duplicate license error");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(409);
    }
  } finally {
    if (companyId) {
      await testPrisma.driver.deleteMany({ where: { companyId } });
      await testPrisma.company.deleteMany({ where: { id: companyId } });
    }
  }
});
test("rejects linking a driver user from another company", async () => {
  const suffix = crypto.randomUUID();
  const companyIds: string[] = [];

  try {
    const companyA = await testPrisma.company.create({
      data: {
        name: `Driver Company A ${suffix}`,
        slug: `driver-company-a-${suffix}`,
      },
    });
    companyIds.push(companyA.id);

    const companyB = await testPrisma.company.create({
      data: {
        name: `Driver Company B ${suffix}`,
        slug: `driver-company-b-${suffix}`,
      },
    });
    companyIds.push(companyB.id);

    const user = await testPrisma.user.create({
      data: {
        companyId: companyB.id,
        name: "Test Driver",
        email: `driver-${suffix}@example.com`,
        passwordHash: "test-hash",
        role: "DRIVER",
      },
    });

    try {
      await createDriver(
        { licenseNo: `LICENSE-${suffix}`, userId: user.id },
        { companyId: companyA.id },
        testPrisma
      );

      throw new Error("Expected cross-company linking to be rejected");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(403);
    }
  } finally {
    if (companyIds.length > 0) {
      await testPrisma.driver.deleteMany({
        where: { companyId: { in: companyIds } },
      });
      await testPrisma.user.deleteMany({
        where: { companyId: { in: companyIds } },
      });
      await testPrisma.company.deleteMany({
        where: { id: { in: companyIds } },
      });
    }
  }
});
test("rejects linking a user without the DRIVER role", async () => {
  const suffix = crypto.randomUUID();
  let companyId: string | undefined;

  try {
    const company = await testPrisma.company.create({
      data: {
        name: `Driver Role Test ${suffix}`,
        slug: `driver-role-${suffix}`,
      },
    });

    companyId = company.id;

    const user = await testPrisma.user.create({
      data: {
        companyId,
        name: "Test Passenger",
        email: `passenger-${suffix}@example.com`,
        passwordHash: "test-hash",
        role: "PASSENGER",
      },
    });

    try {
      await createDriver(
        { licenseNo: `LICENSE-${suffix}`, userId: user.id },
        { companyId },
        testPrisma
      );

      throw new Error("Expected invalid driver role error");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(400);
    }
  } finally {
    if (companyId) {
      await testPrisma.driver.deleteMany({ where: { companyId } });
      await testPrisma.user.deleteMany({ where: { companyId } });
      await testPrisma.company.deleteMany({ where: { id: companyId } });
    }
  }
});
test("rejects linking an inactive DRIVER user", async () => {
  const suffix = crypto.randomUUID();
  let companyId: string | undefined;

  try {
    const company = await testPrisma.company.create({
      data: {
        name: `Inactive Driver Test ${suffix}`,
        slug: `inactive-driver-${suffix}`,
      },
    });

    companyId = company.id;

    const user = await testPrisma.user.create({
      data: {
        companyId,
        name: "Inactive Driver",
        email: `inactive-driver-${suffix}@example.com`,
        passwordHash: "test-hash",
        role: "DRIVER",
        isActive: false,
      },
    });

    try {
      await createDriver(
        { licenseNo: `LICENSE-${suffix}`, userId: user.id },
        { companyId },
        testPrisma
      );

      throw new Error("Expected inactive driver rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(400);
    }
  } finally {
    if (companyId) {
      await testPrisma.driver.deleteMany({ where: { companyId } });
      await testPrisma.user.deleteMany({ where: { companyId } });
      await testPrisma.company.deleteMany({ where: { id: companyId } });
    }
  }
});
test("successfully links an active DRIVER user to a driver record", async () => {
  const suffix = crypto.randomUUID();
  let companyId: string | undefined;

  try {
    const company = await testPrisma.company.create({
      data: {
        name: `Driver Linking Test ${suffix}`,
        slug: `driver-linking-${suffix}`,
      },
    });

    companyId = company.id;

    const user = await testPrisma.user.create({
      data: {
        companyId,
        name: "Active Driver",
        email: `active-driver-${suffix}@example.com`,
        passwordHash: "test-hash",
        role: "DRIVER",
        isActive: true,
      },
    });

    const driver = await createDriver(
      {
        licenseNo: `LICENSE-${suffix}`,
        userId: user.id,
      },
      { companyId },
      testPrisma
    );

    expect(driver.companyId).toBe(companyId);
    expect(driver.userId).toBe(user.id);

    const savedDriver = await testPrisma.driver.findUnique({
      where: { id: driver.id },
    });

    expect(savedDriver?.userId).toBe(user.id);
  } finally {
    if (companyId) {
      await testPrisma.driver.deleteMany({ where: { companyId } });
      await testPrisma.user.deleteMany({ where: { companyId } });
      await testPrisma.company.deleteMany({ where: { id: companyId } });
    }
  }
});
test("returns only drivers belonging to the requesting company", async () => {
  const suffix = crypto.randomUUID();
  const companyIds: string[] = [];

  try {
    const companyA = await testPrisma.company.create({
      data: {
        name: `Driver Tenant A ${suffix}`,
        slug: `driver-tenant-a-${suffix}`,
      },
    });
    companyIds.push(companyA.id);

    const companyB = await testPrisma.company.create({
      data: {
        name: `Driver Tenant B ${suffix}`,
        slug: `driver-tenant-b-${suffix}`,
      },
    });
    companyIds.push(companyB.id);

    await testPrisma.driver.createMany({
      data: [
        {
          companyId: companyA.id,
          licenseNo: `A-${suffix}`,
        },
        {
          companyId: companyB.id,
          licenseNo: `B-${suffix}`,
        },
      ],
    });

    const result = await getDrivers(
      { page: 1, limit: 10 },
      { companyId: companyA.id },
      testPrisma
    );

    expect(result.drivers).toHaveLength(1);
    expect(result.drivers[0]?.companyId).toBe(companyA.id);
    expect(result.pagination.total).toBe(1);
  } finally {
    if (companyIds.length > 0) {
      await testPrisma.driver.deleteMany({
        where: { companyId: { in: companyIds } },
      });
      await testPrisma.company.deleteMany({
        where: { id: { in: companyIds } },
      });
    }
  }
});
test("rejects driver listing when the user has no company", async () => {
  await expect(
    getDrivers(
      { page: 1, limit: 10 },
      { companyId: null },
      testPrisma
    )
  ).rejects.toMatchObject({
    statusCode: 403,
    message: "You are not assigned to a company",
  });
});
test("rejects driver creation when the user has no company", async () => {
  await expect(
    createDriver(
      { licenseNo: `NO-COMPANY-${crypto.randomUUID()}` },
      { companyId: null },
      testPrisma
    )
  ).rejects.toMatchObject({
    statusCode: 403,
    message: "You are not assigned to a company",
  });
});
test("rejects linking a user who is already linked to a driver", async () => {
  const suffix = crypto.randomUUID();

  const company = await testPrisma.company.create({
    data: {
      name: `Driver Link Company ${suffix}`,
      slug: `driver-link-company-${suffix}`,
    },
  });

  const user = await testPrisma.user.create({
    data: {
      companyId: company.id,
      name: "Linked Driver",
      email: `linked-driver-${suffix}@example.com`,
      passwordHash: "test-password-hash",
      role: "DRIVER",
    },
  });

  try {
    await testPrisma.driver.create({
      data: {
        companyId: company.id,
        licenseNo: `FIRST-${suffix}`,
        userId: user.id,
      },
    });

    await expect(
      createDriver(
        {
          licenseNo: `SECOND-${suffix}`,
          userId: user.id,
        },
        { companyId: company.id },
        testPrisma
      )
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "User is already linked to a driver",
    });
  } finally {
    await testPrisma.driver.deleteMany({
      where: { companyId: company.id },
    });
    await testPrisma.user.delete({ where: { id: user.id } });
    await testPrisma.company.delete({ where: { id: company.id } });
  }
});

test("updates driver availability", async () => {
  const suffix = crypto.randomUUID();

  const company = await testPrisma.company.create({
    data: {
      name: `Update Driver Company ${suffix}`,
      slug: `update-driver-company-${suffix}`,
    },
  });

  try {
    const driver = await testPrisma.driver.create({
      data: {
        companyId: company.id,
        licenseNo: `UPDATE-${suffix}`,
        isAvailable: true,
      },
    });

    const updatedDriver = await updateDriver(
      driver.id,
      { isAvailable: false },
      { companyId: company.id },
      testPrisma
    );

    expect(updatedDriver.isAvailable).toBe(false);
  } finally {
    await testPrisma.driver.deleteMany({
      where: { companyId: company.id },
    });
    await testPrisma.company.delete({
      where: { id: company.id },
    });
  }
});
test("prevents a company from updating another company's driver", async () => {
  const suffix = crypto.randomUUID();
  const companyIds: string[] = [];

  try {
    const companyA = await testPrisma.company.create({
      data: {
        name: `Update Tenant A ${suffix}`,
        slug: `update-tenant-a-${suffix}`,
      },
    });
    companyIds.push(companyA.id);

    const companyB = await testPrisma.company.create({
      data: {
        name: `Update Tenant B ${suffix}`,
        slug: `update-tenant-b-${suffix}`,
      },
    });
    companyIds.push(companyB.id);

    const driver = await testPrisma.driver.create({
      data: {
        companyId: companyB.id,
        licenseNo: `TENANT-B-${suffix}`,
        isAvailable: true,
      },
    });

    await expect(
      updateDriver(
        driver.id,
        { isAvailable: false },
        { companyId: companyA.id },
        testPrisma
      )
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Driver not found",
    });

    const unchangedDriver = await testPrisma.driver.findUnique({
      where: { id: driver.id },
    });

    expect(unchangedDriver?.isAvailable).toBe(true);
  } finally {
    if (companyIds.length > 0) {
      await testPrisma.driver.deleteMany({
        where: { companyId: { in: companyIds } },
      });

      await testPrisma.company.deleteMany({
        where: { id: { in: companyIds } },
      });
    }
  }
});
test("rejects updating a driver to an existing license number", async () => {
  const suffix = crypto.randomUUID();

  const company = await testPrisma.company.create({
    data: {
      name: `Duplicate Update Company ${suffix}`,
      slug: `duplicate-update-company-${suffix}`,
    },
  });

  try {
    const firstDriver = await testPrisma.driver.create({
      data: {
        companyId: company.id,
        licenseNo: `FIRST-${suffix}`,
      },
    });

    await testPrisma.driver.create({
      data: {
        companyId: company.id,
        licenseNo: `SECOND-${suffix}`,
      },
    });

    await expect(
      updateDriver(
        firstDriver.id,
        { licenseNo: `SECOND-${suffix}` },
        { companyId: company.id },
        testPrisma
      )
    ).rejects.toMatchObject({
      statusCode: 409,
      message: "A driver with this license number already exists",
    });
  } finally {
    await testPrisma.driver.deleteMany({
      where: { companyId: company.id },
    });
    await testPrisma.company.delete({
      where: { id: company.id },
    });
  }
});
test("gets a driver by ID within the requesting company", async () => {
  const suffix = crypto.randomUUID();

  const company = await testPrisma.company.create({
    data: {
      name: `Driver Detail Company ${suffix}`,
      slug: `driver-detail-${suffix}`,
    },
  });

  try {
    const driver = await testPrisma.driver.create({
      data: {
        companyId: company.id,
        licenseNo: `DETAIL-${suffix}`,
        licenseType: "Commercial",
      },
    });

    const result = await getDriverById(
      driver.id,
      { companyId: company.id },
      testPrisma
    );

    expect(result.id).toBe(driver.id);
    expect(result.licenseNo).toBe(driver.licenseNo);
    expect(result.trips).toEqual([]);
  } finally {
    await testPrisma.driver.deleteMany({
    where: { companyId: company.id },
  });

  await testPrisma.company.delete({
    where: { id: company.id },
  });
  }
});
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
});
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
});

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
});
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
});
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
});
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
});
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
});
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
});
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
});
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
});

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
});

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
});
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
});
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
});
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
});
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
});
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
});
test("prevents a company from retrieving another company's driver", async () => {
  const suffix = crypto.randomUUID();

  const companyA = await testPrisma.company.create({
    data: {
      name: `Driver Detail A ${suffix}`,
      slug: `driver-detail-a-${suffix}`,
    },
  });

  const companyB = await testPrisma.company.create({
    data: {
      name: `Driver Detail B ${suffix}`,
      slug: `driver-detail-b-${suffix}`,
    },
  });

  try {
    const driver = await testPrisma.driver.create({
      data: {
        companyId: companyA.id,
        licenseNo: `ISOLATION-${suffix}`,
      },
    });

    try {
      await getDriverById(
        driver.id,
        { companyId: companyB.id },
        testPrisma
      );

      throw new Error("Expected getDriverById to reject");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(404);
    }
  } finally {
    await testPrisma.driver.deleteMany({
      where: { companyId: companyA.id },
    });

    await testPrisma.company.deleteMany({
      where: { id: { in: [companyA.id, companyB.id] } },
    });
  }
});

test("rejects driver detail retrieval when the user has no company", async () => {
  try {
    await getDriverById(
      crypto.randomUUID(),
      { companyId: null },
      testPrisma
    );

    throw new Error("Expected getDriverById to reject");
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).statusCode).toBe(403);
  }
});
});