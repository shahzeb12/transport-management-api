import { afterAll, describe, expect, test } from "bun:test";
import { testPrisma } from "./test-database";
import { createBooking } from "../../src/modules/bookings/booking.service";
import { createDriver, getDriverById , getDrivers, updateDriver } from "../../src/modules/drivers/driver.service";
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