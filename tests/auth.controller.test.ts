import {
  describe,
  expect,
  mock,
  test,
  beforeEach,
} from "bun:test";

import express from "express";
import request from "supertest";

import { ApiError } from "../src/utils/api-error";
import { errorMiddleware } from "../src/middleware/error.middleware";

import {
  createRegisterController,
  createLoginController,
  createRefreshTokenController,
  createLogoutController,
  createGetCurrentUserController,
} from "../src/modules/auth/auth.controller";

// Inject local mocks instead of globally mocking application modules.
const registerUserMock = mock();
const loginUserMock = mock();
const rotateRefreshTokenMock = mock();
const revokeRefreshTokenMock = mock();
const findUniqueMock = mock();

const registerController = createRegisterController(registerUserMock);
const loginController = createLoginController(loginUserMock);
const refreshTokenController = createRefreshTokenController(rotateRefreshTokenMock);
const logoutController = createLogoutController(revokeRefreshTokenMock);

const getCurrentUserController = createGetCurrentUserController({
  user: {
    findUnique: findUniqueMock,
  },
} as any);

const validRegistration = {
  name: "Test User",
  email: "test@example.com",
  password: "password123",
};

const validLogin = {
  email: "test@example.com",
  password: "password123",
};

const validRefreshToken = {
  refreshToken: "valid-refresh-token",
};

const currentUser = {
  id: "user-123",
  name: "Test User",
  email: "test@example.com",
  role: "PASSENGER",
  companyId: "company-123",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

function createApp() {
  const app = express();

  app.use(express.json());

  app.post("/register", registerController);
  app.post("/login", loginController);
  app.post("/refresh", refreshTokenController);
  app.post("/logout", logoutController);

  app.get(
    "/me",
    (req, _res, next) => {
      (req as any).user = {
        userId: "user-123",
        role: "PASSENGER",
        companyId: "company-123",
      };
      next();
    },
    getCurrentUserController,
  );

  app.use(errorMiddleware);

  return app;
}

describe("Authentication controllers", () => {
  beforeEach(() => {
    registerUserMock.mockReset();
    loginUserMock.mockReset();
    rotateRefreshTokenMock.mockReset();
    revokeRefreshTokenMock.mockReset();
    findUniqueMock.mockReset();
  });

  describe("registerController", () => {
    test("registers a user and returns HTTP 201", async () => {
      registerUserMock.mockResolvedValue(currentUser);

      const response = await request(createApp())
        .post("/register")
        .send(validRegistration);

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        success: true,
        message: "Registration successful",
        data: {
          ...currentUser,
          createdAt: currentUser.createdAt.toISOString(),
        },
      });

      expect(registerUserMock).toHaveBeenCalledWith(validRegistration);
    });

    test("rejects invalid registration input", async () => {
      const response = await request(createApp())
        .post("/register")
        .send({
          name: "A",
          email: "invalid-email",
          password: "123",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe("Validation failed");
      expect(response.body.errors.length).toBeGreaterThan(0);
      expect(registerUserMock).not.toHaveBeenCalled();
    });

    test("forwards registration service errors", async () => {
      registerUserMock.mockRejectedValue(
        new ApiError(409, "Email already registered"),
      );

      const response = await request(createApp())
        .post("/register")
        .send(validRegistration);

      expect(response.status).toBe(409);
      expect(response.body.message).toBe("Email already registered");
    });
  });

  describe("loginController", () => {
    test("logs in a user successfully", async () => {
      const loginResult = {
        accessToken: "access-token",
        refreshToken: "refresh-token",
      };

      loginUserMock.mockResolvedValue(loginResult);

      const response = await request(createApp())
        .post("/login")
        .send(validLogin);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        message: "Login successful",
        data: loginResult,
      });

      expect(loginUserMock).toHaveBeenCalledWith(validLogin);
    });

    test("rejects invalid login input", async () => {
      const response = await request(createApp())
        .post("/login")
        .send({
          email: "invalid-email",
          password: "",
        });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe("Validation failed");
      expect(loginUserMock).not.toHaveBeenCalled();
    });

    test("forwards login service errors", async () => {
      loginUserMock.mockRejectedValue(
        new ApiError(401, "Invalid credentials"),
      );

      const response = await request(createApp())
        .post("/login")
        .send(validLogin);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe("Invalid credentials");
    });
  });

  describe("refreshTokenController", () => {
    test("refreshes a token successfully", async () => {
      const tokenResult = {
        accessToken: "new-access-token",
        refreshToken: "new-refresh-token",
      };

      rotateRefreshTokenMock.mockResolvedValue(tokenResult);

      const response = await request(createApp())
        .post("/refresh")
        .send(validRefreshToken);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        message: "Token refreshed successfully",
        data: tokenResult,
      });

      expect(rotateRefreshTokenMock).toHaveBeenCalledWith(
        validRefreshToken.refreshToken,
      );
    });

    test("rejects an empty refresh token", async () => {
      const response = await request(createApp())
        .post("/refresh")
        .send({ refreshToken: "" });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe("Validation failed");
      expect(rotateRefreshTokenMock).not.toHaveBeenCalled();
    });

    test("forwards refresh service errors", async () => {
      rotateRefreshTokenMock.mockRejectedValue(
        new ApiError(401, "Invalid refresh token"),
      );

      const response = await request(createApp())
        .post("/refresh")
        .send(validRefreshToken);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe("Invalid refresh token");
    });
  });

  describe("logoutController", () => {
    test("logs out successfully", async () => {
      revokeRefreshTokenMock.mockResolvedValue(undefined);

      const response = await request(createApp())
        .post("/logout")
        .send(validRefreshToken);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        message: "Logout successful",
        data: null,
      });

      expect(revokeRefreshTokenMock).toHaveBeenCalledWith(
        validRefreshToken.refreshToken,
      );
    });

    test("rejects an empty refresh token", async () => {
      const response = await request(createApp())
        .post("/logout")
        .send({ refreshToken: "" });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe("Validation failed");
      expect(revokeRefreshTokenMock).not.toHaveBeenCalled();
    });

    test("forwards logout service errors", async () => {
      revokeRefreshTokenMock.mockRejectedValue(
        new ApiError(401, "Invalid refresh token"),
      );

      const response = await request(createApp())
        .post("/logout")
        .send(validRefreshToken);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe("Invalid refresh token");
    });
  });

  describe("getCurrentUserController", () => {
    test("returns the current user", async () => {
      findUniqueMock.mockResolvedValue(currentUser);

      const response = await request(createApp()).get("/me");

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        message: "Current user retrieved successfully",
        data: {
          ...currentUser,
          createdAt: currentUser.createdAt.toISOString(),
        },
      });

      expect(findUniqueMock).toHaveBeenCalledWith({
        where: {
          id: "user-123",
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          companyId: true,
          createdAt: true,
        },
      });
    });

    test("returns 404 when the current user does not exist", async () => {
      findUniqueMock.mockResolvedValue(null);

      const response = await request(createApp()).get("/me");

      expect(response.status).toBe(404);
      expect(response.body.message).toBe("User not found");
    });

    test("forwards database errors to the error middleware", async () => {
      findUniqueMock.mockRejectedValue(
        new ApiError(503, "Database unavailable"),
      );

      const response = await request(createApp()).get("/me");

      expect(response.status).toBe(503);
      expect(response.body.message).toBe("Database unavailable");
    });
  });
});
