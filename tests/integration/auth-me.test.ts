
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import express from "express";
import request from "supertest";

import { createAuthenticate } from "../../src/middleware/auth.middleware";
import { createGetCurrentUserController } from "../../src/modules/auth/auth.controller";
import { generateAccessToken } from "../../src/utils/jwt";
import { testPrisma } from "./test-database";
import { errorMiddleware } from "../../src/middleware/error.middleware";

const app = express();

app.get(
  "/me",
  createAuthenticate(testPrisma),
  createGetCurrentUserController(testPrisma)
);
app.use(errorMiddleware);

describe("GET /me", () => {
  let userId: string;
  let accessToken: string;

  beforeAll(async () => {
    const user = await testPrisma.user.create({
      data: {
        name: "Auth Test User",
        email: `auth-me-${crypto.randomUUID()}@example.com`,
        passwordHash: "test-password-hash",
        role: "PASSENGER",
      },
    });

    userId = user.id;

    accessToken = generateAccessToken({
      userId: user.id,
      role: user.role,
      companyId: user.companyId,
    });
  });

  afterAll(async () => {
    if (userId) {
      await testPrisma.user.deleteMany({
        where: { id: userId },
      });
    }

    await testPrisma.$disconnect();
  });

  test("returns 401 when the authorization header is missing", async () => {
    const response = await request(app).get("/me");

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  test("returns the authenticated user's profile", async () => {
    const response = await request(app)
      .get("/me")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      id: userId,
      name: "Auth Test User",
      role: "PASSENGER",
    });
    expect(response.body.data.passwordHash).toBeUndefined();
  });

  test("rejects an inactive user", async () => {
    await testPrisma.user.update({
      where: { id: userId },
      data: { isActive: false },
    });

    const response = await request(app)
      .get("/me")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });
});
