import { afterAll, describe, expect, test } from "bun:test";
import { testPrisma } from "./test-database";
import { updateVehicleLocation } from "../../src/modules/vehicles/vehicle.service";

describe("Vehicle live location", () => {
  const suffix = crypto.randomUUID();
  const companyIds: string[] = [];
  const vehicleIds: string[] = [];

  async function createCompany(label: string) {
    const company = await testPrisma.company.create({
      data: { name: `${label} ${suffix}`, slug: `${label}-${suffix}` },
    });
    companyIds.push(company.id);
    return company;
  }

  async function createVehicle(companyId: string) {
    const vehicle = await testPrisma.vehicle.create({
      data: {
        companyId,
        registrationNo: `LOC-${crypto.randomUUID()}`,
        capacity: 30,
      },
    });
    vehicleIds.push(vehicle.id);
    return vehicle;
  }

  afterAll(async () => {
    if (vehicleIds.length > 0) {
      await testPrisma.vehicle.deleteMany({ where: { id: { in: vehicleIds } } });
    }
    if (companyIds.length > 0) {
      await testPrisma.company.deleteMany({ where: { id: { in: companyIds } } });
    }
    await testPrisma.$disconnect();
  });

  test("stores coordinates and timestamp for a company vehicle", async () => {
    const company = await createCompany("loc-company");
    const vehicle = await createVehicle(company.id);

    const updated = await updateVehicleLocation(
      vehicle.id,
      { lat: 24.8607, lng: 67.0011 },
      { companyId: company.id },
      testPrisma,
    );

    expect(updated.currentLat).toBeCloseTo(24.8607);
    expect(updated.currentLng).toBeCloseTo(67.0011);
    expect(updated.lastLocationAt).not.toBeNull();
  });

  test("rejects vehicles from another company", async () => {
    const companyA = await createCompany("loc-a");
    const companyB = await createCompany("loc-b");
    const vehicle = await createVehicle(companyA.id);

    await expect(
      updateVehicleLocation(
        vehicle.id,
        { lat: 1, lng: 1 },
        { companyId: companyB.id },
        testPrisma,
      ),
    ).rejects.toMatchObject({ statusCode: 404, message: "Vehicle not found" });
  });

  test("rejects users without a company", async () => {
    await expect(
      updateVehicleLocation(
        "some-id",
        { lat: 1, lng: 1 },
        { companyId: null },
        testPrisma,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
