import type { PrismaClient } from "../../generated/prisma/client";
import { hashPassword } from "../../src/utils/password";

export async function seedUsers(
  prisma: PrismaClient,
  companies: {
    companyA: { id: string };
    companyB: { id: string };
  }
) {
  console.log("Seeding users...");

  const passwordHash = await hashPassword("TestPassword123!");

  const users = [
    {
      name: "Alpha Admin",
      email: "admin.alpha@example.com",
      role: "COMPANY_ADMIN" as const,
      companyId: companies.companyA.id,
    },
    {
      name: "Beta Admin",
      email: "admin.beta@example.com",
      role: "COMPANY_ADMIN" as const,
      companyId: companies.companyB.id,
    },
    {
      name: "Alpha Dispatcher",
      email: "user.alpha@example.com",
      role: "DISPATCHER" as const,
      companyId: companies.companyA.id,
    },
    {
      name: "Beta Dispatcher",
      email: "user.beta@example.com",
      role: "DISPATCHER" as const,
      companyId: companies.companyB.id,
    },
{
  name: "Alpha Passenger",
  email: "passenger.alpha@example.com",
  role: "PASSENGER" as const,
  companyId: companies.companyA.id,
},
{
  name: "Beta Passenger",
  email: "passenger.beta@example.com",
  role: "PASSENGER" as const,
  companyId: companies.companyB.id,
},
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {
        companyId: user.companyId,
        role: user.role,
        passwordHash,
      },
      create: {
        ...user,
        passwordHash,
      },
    });
  }

  console.log("Users ready.");
}
