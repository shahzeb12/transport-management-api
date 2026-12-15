import type { PrismaClient } from "../../generated/prisma/client";

import { seedCompanies } from "./company.seed";
import { seedUsers } from "./user.seed";
import { seedVehicles } from "./vehicle.seed";
import { seedDrivers } from "./driver.seed";
import { seedTrips } from "./trip.seed";
import { seedBookings } from "./booking.seed";

export async function runSeeders(prisma: PrismaClient) {
  console.log("Starting database seed...");

  const companies = await seedCompanies(prisma);

  await seedUsers(prisma, companies);
  await seedVehicles(prisma, companies);
  await seedDrivers(prisma, companies);
  await seedTrips(prisma, companies);
  await seedBookings(prisma);
  console.log("Database seeding completed.");
}
