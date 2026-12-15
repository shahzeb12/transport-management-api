import type { PrismaClient } from "../../generated/prisma/client";

export async function seedCompanies(prisma: PrismaClient) {
  console.log("Seeding companies...");

  const companyA = await prisma.company.upsert({
    where: { slug: "tenant-alpha" },
    update: {},
    create: {
      name: "Tenant Alpha",
      slug: "tenant-alpha",
    },
  });

  const companyB = await prisma.company.upsert({
    where: { slug: "tenant-beta" },
    update: {},
    create: {
      name: "Tenant Beta",
      slug: "tenant-beta",
    },
  });

  console.log("Companies ready:", {
    companyA: companyA.id,
    companyB: companyB.id,
  });

  return { companyA, companyB };
}
