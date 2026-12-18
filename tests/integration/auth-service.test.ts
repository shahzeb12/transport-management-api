
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  test,
} from "bun:test";

import {
  loginUser,
  registerUser,
} from "../../src/modules/auth/auth.service";

import { testPrisma } from "./test-database";
import { comparePassword } from "../../src/utils/password";
import { ApiError } from "../../src/utils/api-error";

describe("Authentication service integration", () => {
  const email = `auth-service-${crypto.randomUUID()}@example.com`;
  const password = "TestPassword123!";

  let userId: string;

  beforeAll(async () => {
    const database = await testPrisma.$queryRaw<
      { database: string }[]
    >`SELECT current_database() AS database`;

    if (database[0]?.database !== "transport_test_db") {
      throw new Error("Unsafe database for authentication tests");
    }
  });

  afterAll(async () => {
    if (userId) {
      await testPrisma.user.deleteMany({
        where: { id: userId },
      });
    }

    await testPrisma.$disconnect();
  });

  test("registers a passenger with a hashed password", async () => {
    const user = await registerUser(
      {
        name: "Auth Service Test",
        email,
        password,
      },
      testPrisma,
    );

    userId = user.id;

    expect(user.email).toBe(email);
    expect(user.role).toBe("PASSENGER");
    expect(user).not.toHaveProperty("passwordHash");

    const storedUser = await testPrisma.user.findUnique({
      where: { id: userId },
    });

    expect(storedUser).not.toBeNull();
    expect(storedUser!.passwordHash).not.toBe(password);

    expect(
      await comparePassword(password, storedUser!.passwordHash),
    ).toBe(true);
  });

  test("rejects duplicate email registration", async () => {
    try {
      await registerUser(
        {
          name: "Duplicate Test",
          email,
          password,
        },
        testPrisma,
      );

      throw new Error("Expected registration to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(409);
    }
  });

  test("logs in and issues access and refresh tokens", async () => {
    const result = await loginUser(
      { email, password },
      testPrisma,
    );

    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();
    expect(result.user.id).toBe(userId);
    expect(result.user.email).toBe(email);
    expect(result.user.role).toBe("PASSENGER");
    expect(result.user).not.toHaveProperty("passwordHash");

    const storedRefreshToken = await testPrisma.refreshToken.findUnique({
      where: {
        tokenHash: (await import("../../src/utils/refresh-token"))
          .hashRefreshToken(result.refreshToken),
      },
    });

    expect(storedRefreshToken).not.toBeNull();
    expect(storedRefreshToken!.userId).toBe(userId);
  });

  test("rejects an unknown email", async () => {
    try {
      await loginUser(
        {
          email: `unknown-${crypto.randomUUID()}@example.com`,
          password,
        },
        testPrisma,
      );

      throw new Error("Expected login to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(401);
      expect((error as ApiError).message).toBe(
        "Invalid email or password",
      );
    }
  });

  test("rejects an incorrect password", async () => {
    try {
      await loginUser(
        {
          email,
          password: "WrongPassword123!",
        },
        testPrisma,
      );

      throw new Error("Expected login to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(401);
      expect((error as ApiError).message).toBe(
        "Invalid email or password",
      );
    }
  });

  test("rejects login for an inactive user", async () => {
    await testPrisma.user.update({
      where: { id: userId },
      data: { isActive: false },
    });

    try {
      await loginUser(
        { email, password },
        testPrisma,
      );

      throw new Error("Expected login to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(401);
    } finally {
      await testPrisma.user.update({
        where: { id: userId },
        data: { isActive: true },
      });
    }
  });
});

