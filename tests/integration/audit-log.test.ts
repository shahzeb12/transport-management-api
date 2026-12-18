import { afterAll, describe, expect, test } from "bun:test";
import express from "express";
import request from "supertest";

import { requestIdMiddleware } from "../../src/middleware/request-id.middleware";
import { createAuditMiddleware } from "../../src/middleware/audit.middleware";
import { errorMiddleware } from "../../src/middleware/error.middleware";
import { ApiError } from "../../src/utils/api-error";
import { testPrisma } from "./test-database";

const AUDIT_PATH_PREFIX = "/api/v1/things";

const app = express();

app.use(express.json());
app.use(requestIdMiddleware);

app.use((req, _res, next) => {
  (req as express.Request & { user?: unknown }).user = {
    userId: "audit-actor-1",
    actorRole: "COMPANY_ADMIN",
    role: "COMPANY_ADMIN",
    companyId: "audit-company-1",
  };
  next();
});

app.use(createAuditMiddleware(testPrisma));

app.post(`${AUDIT_PATH_PREFIX}/fail`, (_req, _res, next) => {
  next(new ApiError(400, "Bad request"));
});

app.post(`${AUDIT_PATH_PREFIX}/:id`, (req, res) => {
  res.status(201).json({
    success: true,
    message: "Created",
    data: { id: req.params.id },
  });
});

app.get(AUDIT_PATH_PREFIX, (_req, res) => {
  res.status(200).json({ success: true, message: "Listed", data: [] });
});

app.use(errorMiddleware);

async function waitForAuditRows(
  where: Parameters<typeof testPrisma.auditLog.findMany>[0]["where"],
  minimum: number,
  timeoutMs = 3_000,
) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const rows = await testPrisma.auditLog.findMany({ where });
    if (rows.length >= minimum) {
      return rows;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  throw new Error(`Audit rows did not appear within ${timeoutMs}ms`);
}

describe("Audit log middleware", () => {
  afterAll(async () => {
    await testPrisma.auditLog.deleteMany({
      where: { path: { startsWith: AUDIT_PATH_PREFIX } },
    });
    await testPrisma.$disconnect();
  });

  test("records successful mutations with actor, entity, and request id", async () => {
    const thingId = crypto.randomUUID();
    const response = await request(app)
      .post(`${AUDIT_PATH_PREFIX}/${thingId}`)
      .send({ name: "Test" });

    expect(response.status).toBe(201);

    const rows = await waitForAuditRows(
      { path: `${AUDIT_PATH_PREFIX}/${thingId}` },
      1,
    );

    const row = rows[0]!;
    expect(row.method).toBe("POST");
    expect(row.action).toBe(`POST ${AUDIT_PATH_PREFIX}/${thingId}`);
    expect(row.actorId).toBe("audit-actor-1");
    expect(row.actorRole).toBe("COMPANY_ADMIN");
    expect(row.companyId).toBe("audit-company-1");
    expect(row.entityType).toBe("things");
    expect(row.entityId).toBe(thingId);
    expect(row.statusCode).toBe(201);
    expect(row.requestId).toBe(response.headers["x-request-id"]);
  });

  test("records failed mutations with the error status and entity data", async () => {
    const response = await request(app).post(`${AUDIT_PATH_PREFIX}/fail`);

    expect(response.status).toBe(400);

    const rows = await waitForAuditRows(
      { path: `${AUDIT_PATH_PREFIX}/fail`, statusCode: 400 },
      1,
    );

    expect(rows[0]!.method).toBe("POST");
    expect(rows[0]!.statusCode).toBe(400);
    expect(rows[0]!.actorId).toBe("audit-actor-1");
    // Routing context is restored by Express on error paths; entity data
    // must still be derived correctly from the URL.
    expect(rows[0]!.entityType).toBe("things");
    expect(rows[0]!.entityId).toBeNull();
  });

  test("does not record read-only requests", async () => {
    const response = await request(app).get(AUDIT_PATH_PREFIX);

    expect(response.status).toBe(200);

    await new Promise((resolve) => setTimeout(resolve, 200));

    const rows = await testPrisma.auditLog.findMany({
      where: {
        path: AUDIT_PATH_PREFIX,
        method: "GET",
      },
    });

    expect(rows).toHaveLength(0);
  });

  test("records mutations that have no authenticated actor", async () => {
    const anonymousApp = express();

    anonymousApp.use(express.json());
    anonymousApp.use(requestIdMiddleware);
    anonymousApp.use(createAuditMiddleware(testPrisma));
    anonymousApp.post(`${AUDIT_PATH_PREFIX}/anonymous`, (_req, res) => {
      res.status(201).json({ success: true });
    });
    anonymousApp.use(errorMiddleware);

    const response = await request(anonymousApp).post(
      `${AUDIT_PATH_PREFIX}/anonymous`,
    );

    expect(response.status).toBe(201);

    const rows = await waitForAuditRows(
      { path: `${AUDIT_PATH_PREFIX}/anonymous` },
      1,
    );

    expect(rows[0]!.actorId).toBeNull();
    expect(rows[0]!.actorRole).toBeNull();
  });
});
