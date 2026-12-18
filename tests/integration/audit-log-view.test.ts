import { afterAll, describe, expect, test } from "bun:test";
import { testPrisma } from "./test-database";
import { getAuditLogs } from "../../src/modules/audit/audit.service";
import { ApiError } from "../../src/utils/api-error";

describe("Audit log listing", () => {
  const suffix = crypto.randomUUID();
  const companyAId = `audit-view-a-${suffix}`;
  const companyBId = `audit-view-b-${suffix}`;
  const entityId = crypto.randomUUID();

  afterAll(async () => {
    await testPrisma.auditLog.deleteMany({
      where: { entityId },
    });
    await testPrisma.$disconnect();
  });

  async function seedLog(
    overrides: Partial<{
      companyId: string | null;
      method: string;
      path: string;
      statusCode: number;
      entityType: string;
      action: string;
    }> = {}
  ) {
    return testPrisma.auditLog.create({
      data: {
        actorId: `actor-${suffix}`,
        actorRole: "COMPANY_ADMIN",
        companyId: overrides.companyId ?? companyAId,
        action: overrides.action ?? "POST /api/v1/bookings",
        entityType: overrides.entityType ?? "bookings",
        entityId,
        method: overrides.method ?? "POST",
        path: overrides.path ?? "/api/v1/bookings",
        statusCode: overrides.statusCode ?? 201,
        requestId: crypto.randomUUID(),
      },
    });
  }

  test("company admin only sees own company entries", async () => {
    await seedLog({ companyId: companyAId });
    await seedLog({ companyId: companyBId, path: "/api/v1/vehicles" });

    const result = await getAuditLogs(
      { page: 1, limit: 100, search: suffix },
      { companyId: companyAId, role: "COMPANY_ADMIN" },
      testPrisma,
    );

    expect(result.data.length).toBeGreaterThan(0);
    expect(
      result.data.every((log) => log.companyId === companyAId),
    ).toBe(true);
    expect(
      result.data.some((log) => log.companyId === companyBId),
    ).toBe(false);
  });

  test("super admin sees entries across companies", async () => {
    const result = await getAuditLogs(
      { page: 1, limit: 100, search: suffix },
      { companyId: null, role: "SUPER_ADMIN" },
      testPrisma,
    );

    const companies = new Set(result.data.map((log) => log.companyId));
    expect(companies.has(companyAId)).toBe(true);
    expect(companies.has(companyBId)).toBe(true);
  });

  test("filters by method and status code", async () => {
    await seedLog({ method: "DELETE", statusCode: 200, path: "/api/v1/users/me" });

    const result = await getAuditLogs(
      { page: 1, limit: 100, method: "DELETE", statusCode: 200, search: suffix },
      { companyId: companyAId, role: "COMPANY_ADMIN" },
      testPrisma,
    );

    expect(result.data.length).toBeGreaterThan(0);
    expect(
      result.data.every(
        (log) => log.method === "DELETE" && log.statusCode === 200,
      ),
    ).toBe(true);
  });

  test("returns pagination metadata", async () => {
    const result = await getAuditLogs(
      { page: 1, limit: 2, search: suffix },
      { companyId: companyAId, role: "COMPANY_ADMIN" },
      testPrisma,
    );

    expect(result.pagination.page).toBe(1);
    expect(result.pagination.limit).toBe(2);
    expect(result.pagination.total).toBeGreaterThanOrEqual(result.data.length);
    expect(result.pagination.totalPages).toBe(
      Math.ceil(result.pagination.total / 2),
    );
    expect(result.data.length).toBeLessThanOrEqual(2);
  });

  test("rejects company users without a company", async () => {
    await expect(
      getAuditLogs(
        { page: 1, limit: 10, search: suffix },
        { companyId: null, role: "PASSENGER" },
        testPrisma,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: "You are not assigned to a company",
    });
  });
});
