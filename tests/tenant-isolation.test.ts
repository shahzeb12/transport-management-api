import { describe, mock, expect, test } from "bun:test";
import { buildUsersWhere } from "../src/modules/users/user.service";
import { buildVehiclesWhere, updateVehicle } from "../src/modules/vehicles/vehicle.service";
import { calculateAvailableSeats } from "../src/modules/bookings/utils/seat-availability";
import {
  createVehicleSchema,
  getVehiclesQuerySchema,
} from "../src/modules/vehicles/vehicle.validation";
import { buildDriversWhere } from "../src/modules/drivers/driver.service";

describe("Tenant isolation", () => {
  const alphaAdmin = {
    userId: "alpha-admin-id",
    role: "COMPANY_ADMIN",
    companyId: "company-alpha",
  };

  const betaAdmin = {
    userId: "beta-admin-id",
    role: "COMPANY_ADMIN",
    companyId: "company-beta",
  };

  test("Alpha admin can only query Alpha users", () => {
    const where = buildUsersWhere(alphaAdmin);

    expect(where).toEqual({
      companyId: "company-alpha",
    });
  });

  test("Beta admin can only query Beta users", () => {
    const where = buildUsersWhere(betaAdmin);

    expect(where).toEqual({
      companyId: "company-beta",
    });
  });

  test("Search filters do not remove tenant restrictions", () => {
    const where = buildUsersWhere(alphaAdmin, "john");

    expect(where).toEqual({
      companyId: "company-alpha",
      OR: [
        { name: { contains: "john", mode: "insensitive" } },
        { email: { contains: "john", mode: "insensitive" } },
      ],
    });
  });

  test("Company admin without a company receives an error", () => {
    const unassignedAdmin = {
      userId: "unassigned-admin-id",
      role: "COMPANY_ADMIN",
      companyId: null,
    };

    expect(() => buildUsersWhere(unassignedAdmin)).toThrow(
      "Company administrator is not assigned to a company"
    );
  });
test("Super admin can query users across all companies", () => {
  const superAdmin = {
    userId: "super-admin-id",
    role: "SUPER_ADMIN",
    companyId: null,
  };

  const where = buildUsersWhere(superAdmin);

  expect(where).toEqual({});
});
    test("Alpha admin can only query Alpha vehicles", () => {
    const where = buildVehiclesWhere("company-alpha", {});

    expect(where).toEqual({
      companyId: "company-alpha",
    });
  });

  test("Beta admin can only query Beta vehicles", () => {
    const where = buildVehiclesWhere("company-beta", {});

    expect(where).toEqual({
      companyId: "company-beta",
    });
  });

  test("Vehicle search does not remove tenant restrictions", () => {
    const where = buildVehiclesWhere("company-alpha", {
      search: "Toyota",
    });

    expect(where).toEqual({
      companyId: "company-alpha",
      OR: [
        { registrationNo: { contains: "Toyota", mode: "insensitive" } },
        { make: { contains: "Toyota", mode: "insensitive" } },
        { model: { contains: "Toyota", mode: "insensitive" } },
      ],
    });
  });

  test("Active status filter preserves tenant restrictions", () => {
    const where = buildVehiclesWhere("company-alpha", {
      isActive: false,
    });

    expect(where).toEqual({
      companyId: "company-alpha",
      isActive: false,
    });
  });
test("Vehicle update returns 404 when no company-scoped vehicle is updated", async () => {
  const db = {
    vehicle: {
      findFirst: mock(() =>
        Promise.resolve({
          id: "vehicle-alpha",
          companyId: "company-alpha",
          registrationNo: "ABC-123",
        })
      ),
      updateMany: mock(() => Promise.resolve({ count: 0 })),
    },
  } as any;

  await expect(
    updateVehicle(
      "vehicle-alpha",
      { make: "Toyota" },
      { companyId: "company-alpha" },
      db
    )
  ).rejects.toMatchObject({
    statusCode: 404,
    message: "Vehicle not found",
  });
});
  test("Vehicle update is restricted to the authenticated company", async () => {
  const updateMany = mock(() =>
    Promise.resolve({ count: 1 })
  );

  const findFirst = mock(() =>
    Promise.resolve({
      id: "vehicle-alpha",
      companyId: "company-alpha",
    })
  );

  const db = {
    vehicle: {
      findFirst: mock(() =>
        Promise.resolve({
          id: "vehicle-alpha",
          companyId: "company-alpha",
          registrationNo: "ABC-123",
        })
      ),
      updateMany,
      findFirstOrThrow: findFirst,
    },
  } as any;

  await updateVehicle(
    "vehicle-alpha",
    { make: "Toyota" },
    { companyId: "company-alpha" },
    db
  );

  expect(updateMany).toHaveBeenCalledWith({
    where: {
      id: "vehicle-alpha",
      companyId: "company-alpha",
    },
    data: { make: "Toyota" },
  });
});
  
  describe("Driver tenant isolation", () => {
  test("Alpha admin can only query Alpha drivers", () => {
    const where = buildDriversWhere("company-alpha", {});

    expect(where).toEqual({
      companyId: "company-alpha",
    });
  });

  test("Beta admin can only query Beta drivers", () => {
    const where = buildDriversWhere("company-beta", {});

    expect(where).toEqual({
      companyId: "company-beta",
    });
  });

  test("Driver search does not remove tenant restrictions", () => { 
    const where = buildDriversWhere("company-alpha", {
      search: "commercial",
    });

    expect(where).toEqual({
      companyId: "company-alpha", 
      OR: [
        { licenseNo: { contains: "commercial", mode: "insensitive" } },
        { licenseType: { contains: "commercial", mode: "insensitive" } },
      ],
    });
  });

  test("Availability filter preserves tenant restrictions", () => {
    const where = buildDriversWhere("company-alpha", {
      isAvailable: false,
    });

    expect(where).toEqual({
      companyId: "company-alpha",
      isAvailable: false,
    });
  });
});

  describe("Booking seat availability", () => {
  test("calculates available seats correctly", () => {
    expect(calculateAvailableSeats(30, 10)).toBe(20);
  });

  test("returns zero when the vehicle is full", () => {
    expect(calculateAvailableSeats(30, 30)).toBe(0);
  });

  test("never returns negative available seats", () => {
    expect(calculateAvailableSeats(30, 35)).toBe(0);
  });
});
});