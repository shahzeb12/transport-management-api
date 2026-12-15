import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required for integration tests");
}

const parsedUrl = new URL(databaseUrl);

if (parsedUrl.pathname !== "/transport_test_db") {
  throw new Error(
    "Integration tests can only run against transport_test_db"
  );
}

const adapter = new PrismaPg({
  connectionString: databaseUrl,
});

export const testPrisma = new PrismaClient({ adapter });
