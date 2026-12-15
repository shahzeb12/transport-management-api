import type { PrismaClient } from "../../generated/prisma/client";

export async function seedVehicles(
  prisma: PrismaClient,
  companies: {
    companyA: { id: string };
    companyB: { id: string };
  }
) {
  console.log("Seeding vehicles...");

  const vehicles = [
    {
      companyId: companies.companyA.id,
      registrationNo: "ABC-123",
      make: "Toyota",
      model: "Coaster",
      year: 2022,
      capacity: 30,
    },
    {
      companyId: companies.companyB.id,
      registrationNo: "ABC-123",
      make: "Honda",
      model: "Coaster",
      year: 2023,
      capacity: 25,
    },
  ];

  for (const vehicle of vehicles) {
    await prisma.vehicle.upsert({
      where: {
        companyId_registrationNo: {
          companyId: vehicle.companyId,
          registrationNo: vehicle.registrationNo,
        },
      },
      update: {
        make: vehicle.make,
        model: vehicle.model,
        year: vehicle.year,
        capacity: vehicle.capacity,
      },
      create: vehicle,
    });
  }

  console.log("Vehicles ready.");
}
