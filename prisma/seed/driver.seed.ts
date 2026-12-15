import type { PrismaClient } from "../../generated/prisma/client";

export async function seedDrivers(
  prisma: PrismaClient,
  companies: {
    companyA: { id: string };
    companyB: { id: string };
  }
) {
  console.log("Seeding drivers...");

  const drivers = [
    {
      companyId: companies.companyA.id,
      licenseNo: "ALPHA-DL-001",
      licenseType: "Commercial",
      licenseExpiry: new Date("2028-12-31"),
    },
    {
      companyId: companies.companyA.id,
      licenseNo: "ALPHA-DL-002",
      licenseType: "Commercial",
      licenseExpiry: new Date("2029-06-30"),
    },
    {
      companyId: companies.companyB.id,
      licenseNo: "BETA-DL-001",
      licenseType: "Commercial",
      licenseExpiry: new Date("2028-09-30"),
    },
    {
      companyId: companies.companyB.id,
      licenseNo: "BETA-DL-002",
      licenseType: "Commercial",
      licenseExpiry: new Date("2029-03-31"),
    },
  ];

  for (const driver of drivers) {
    await prisma.driver.upsert({
      where: {
        companyId_licenseNo: {
          companyId: driver.companyId,
          licenseNo: driver.licenseNo,
        },
      },
      update: {
        licenseType: driver.licenseType,
        licenseExpiry: driver.licenseExpiry,
      },
      create: driver,
    });
  }

  console.log("Drivers ready.");
}
