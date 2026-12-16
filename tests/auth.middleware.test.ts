
import { describe, expect, mock, test, beforeEach, afterEach } from "bun:test";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import { env } from "../src/config/env";
import { ApiError } from "../src/utils/api-error";

// Mock Prisma so these tests never access the real database.
const findUniqueMock = mock();

mock.module("../src/config/database", () => ({
  prisma: {
    user: {
      findUnique: findUniqueMock,
    },
  },
}));

const { authenticate } = await import("../src/middleware/auth.middleware");

const validPayload = {
  userId: "user-123",
  role: "ADMIN",
  companyId: "company-token",
};

const activeUser = {
  id: "user-123",
  role: "MANAGER",
  companyId: "company-db",
  isActive: true,
};

function createToken(payload = validPayload) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: "15m",
    algorithm: "HS256",
  });
}

function createApp() {
  const app = express();

  app.get("/protected", authenticate, (req: any, res) => {
    res.status(200).json({
      user: req.user,
    });
  });

  app.use(
    (
      error: ApiError,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      res.status(error.statusCode || 500).json({
        message: error.message,
      });
    },
  );

  return app;
}

describe("Authentication middleware", () => {
  beforeEach(() => {
    findUniqueMock.mockReset();
  });

  afterEach(() => {
    findUniqueMock.mockReset();
  });

  test("rejects requests without an authorization header", async () => {
    const response = await request(createApp()).get("/protected");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Authentication required");
    expect(findUniqueMock).not.toHaveBeenCalled();
  });

  test("rejects an authorization header without a Bearer scheme", async () => {
    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", "Basic some-token");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid authorization header");
    expect(findUniqueMock).not.toHaveBeenCalled();
  });

  test("rejects an authorization header without a token", async () => {
    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", "Bearer");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid authorization header");
    expect(findUniqueMock).not.toHaveBeenCalled();
  });

  test("rejects an authorization header containing extra parts", async () => {
    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", "Bearer token extra");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid authorization header");
    expect(findUniqueMock).not.toHaveBeenCalled();
  });

  test("accepts case-insensitive Bearer scheme and normalizes whitespace", async () => {
    findUniqueMock.mockResolvedValue(activeUser);

    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", `bearer   ${createToken()}`);

    expect(response.status).toBe(200);
    expect(response.body.user.userId).toBe(activeUser.id);
    expect(findUniqueMock).toHaveBeenCalledTimes(1);
  });

  test("rejects an invalid JWT", async () => {
    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", "Bearer invalid-token");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid or expired access token");
    expect(findUniqueMock).not.toHaveBeenCalled();
  });

  test("rejects an expired JWT", async () => {
    const expiredToken = jwt.sign(validPayload, env.JWT_ACCESS_SECRET, {
      expiresIn: -1,
      algorithm: "HS256",
    });

    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", `Bearer ${expiredToken}`);

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid or expired access token");
    expect(findUniqueMock).not.toHaveBeenCalled();
  });

  test("rejects a user that does not exist", async () => {
    findUniqueMock.mockResolvedValue(null);

    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", `Bearer ${createToken()}`);

    expect(response.status).toBe(401);
    expect(response.body.message).toBe(
      "User account is inactive or unavailable",
    );
  });

  test("rejects an inactive user", async () => {
    findUniqueMock.mockResolvedValue({
      ...activeUser,
      isActive: false,
    });

    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", `Bearer ${createToken()}`);

    expect(response.status).toBe(401);
    expect(response.body.message).toBe(
      "User account is inactive or unavailable",
    );
  });

  test("attaches current database user details to the request", async () => {
    findUniqueMock.mockResolvedValue(activeUser);

    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", `Bearer ${createToken()}`);

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({
      userId: activeUser.id,
      role: activeUser.role,
      companyId: activeUser.companyId,
    });

    // Confirm database values are used instead of JWT role/companyId.
    expect(response.body.user.role).toBe("MANAGER");
    expect(response.body.user.companyId).toBe("company-db");
  });

  test("accepts a user with a null companyId", async () => {
    findUniqueMock.mockResolvedValue({
      ...activeUser,
      companyId: null,
    });

    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", `Bearer ${createToken()}`);

    expect(response.status).toBe(200);
    expect(response.body.user.companyId).toBeNull();
  });

  test("passes database errors to the error handler", async () => {
    findUniqueMock.mockRejectedValue(new Error("Database unavailable"));

    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", `Bearer ${createToken()}`);

    expect(response.status).toBe(500);
    expect(response.body.message).toBe("Database unavailable");
  });
});
