import { describe, expect, mock, test } from "bun:test";
import {
  buildVehiclesWhere,
  updateVehicle,
} from "../../src/modules/vehicles/vehicle.service";

describe("Vehicle tenant isolation", () => {
  test("Alpha admin can only query Alpha vehicles", () => {
    expect(buildVehiclesWhere("company-alpha", {})).toEqual({
      companyId: "company-alpha",
    });
  });

  test("Beta admin can only query Beta vehicles", () => {
    expect(buildVehiclesWhere("company-beta", {})).toEqual({
      companyId: "company-beta",
    });
  });

  test("Vehicle search does not remove tenant restrictions", () => {
    expect(
      buildVehiclesWhere("company-alpha", { search: "Toyota" }),
    ).toEqual({
      companyId: "company-alpha",
      OR: [
        { registrationNo: { contains: "Toyota", mode: "insensitive" } },
        { make: { contains: "Toyota", mode: "insensitive" } },
        { model: { contains: "Toyota", mode: "insensitive" } },
      ],
    });
  });

  test("Active status filter preserves tenant restrictions", () => {
    expect(
      buildVehiclesWhere("company-alpha", { isActive: false }),
    ).toEqual({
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
          }),
        ),
        updateMany: mock(() => Promise.resolve({ count: 0 })),
      },
    } as any;

    await expect(
      updateVehicle(
        "vehicle-alpha",
        { make: "Toyota" },
        { companyId: "company-alpha" },
        db,
      ),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Vehicle not found",
    });
  });

  test("Vehicle update is restricted to the authenticated company", async () => {
    const updateMany = mock(() => Promise.resolve({ count: 1 }));

    const db = {
      vehicle: {
        findFirst: mock(() =>
          Promise.resolve({
            id: "vehicle-alpha",
            companyId: "company-alpha",
            registrationNo: "ABC-123",
          }),
        ),
        updateMany,
        findFirstOrThrow: mock(() =>
          Promise.resolve({
            id: "vehicle-alpha",
            companyId: "company-alpha",
          }),
        ),
      },
    } as any;

    await updateVehicle(
      "vehicle-alpha",
      { make: "Toyota" },
      { companyId: "company-alpha" },
      db,
    );

    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: "vehicle-alpha",
        companyId: "company-alpha",
      },
      data: { make: "Toyota" },
    });
  });
});
