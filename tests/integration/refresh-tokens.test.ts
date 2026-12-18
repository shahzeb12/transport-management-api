
import { afterAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";

import { testPrisma } from "./test-database";

import {
  issueRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
} from "../../src/modules/auth/refresh-token.service";

import {
  generateRefreshToken,
  hashRefreshToken,
} from "../../src/utils/refresh-token";

async function createTestUser() {
  return testPrisma.user.create({
    data: {
      name: "Refresh Token Test User",
      email: `refresh-test-${randomUUID()}@example.com`,
      passwordHash: "test-password-hash",
    },
  });
}

async function cleanupUser(userId: string) {
  await testPrisma.user.deleteMany({
    where: { id: userId },
  });
}

afterAll(async () => {
  await testPrisma.$disconnect();
});

describe("Refresh token integration tests", () => {
  test("issues a refresh token and stores only its hash", async () => {
    const user = await createTestUser();

    try {
      const token = await issueRefreshToken(user.id, testPrisma);

      const storedToken = await testPrisma.refreshToken.findUnique({
        where: {
          tokenHash: hashRefreshToken(token),
        },
      });

      expect(storedToken).not.toBeNull();
      expect(storedToken?.tokenHash).not.toBe(token);
      expect(storedToken?.userId).toBe(user.id);
      expect(storedToken?.revokedAt).toBeNull();
      expect(storedToken?.expiresAt.getTime()).toBeGreaterThan(Date.now());
      expect(storedToken?.familyId).toBeTruthy();
    } finally {
      await cleanupUser(user.id);
    }
  });

  test("rotates a refresh token and invalidates the original", async () => {
    const user = await createTestUser();

    try {
      const originalToken = await issueRefreshToken(user.id, testPrisma);

      const originalRecord = await testPrisma.refreshToken.findUniqueOrThrow({
        where: {
          tokenHash: hashRefreshToken(originalToken),
        },
      });

      const result = await rotateRefreshToken(originalToken, testPrisma);

      expect(result.accessToken).toBeTruthy();
      expect(result.refreshToken).toBeTruthy();
      expect(result.refreshToken).not.toBe(originalToken);

      const updatedOriginal =
        await testPrisma.refreshToken.findUniqueOrThrow({
          where: { id: originalRecord.id },
        });

      const replacement = await testPrisma.refreshToken.findUniqueOrThrow({
        where: {
          tokenHash: hashRefreshToken(result.refreshToken),
        },
      });

      expect(updatedOriginal.revokedAt).not.toBeNull();
      expect(updatedOriginal.replacedBy).toBe(replacement.id);
      expect(replacement.familyId).toBe(originalRecord.familyId);
      expect(replacement.revokedAt).toBeNull();
    } finally {
      await cleanupUser(user.id);
    }
  });

  test("rejects an invalid refresh token", async () => {
    await expect(
      rotateRefreshToken("invalid-refresh-token", testPrisma)
    ).rejects.toMatchObject({
      statusCode: 401,
      message: "Invalid refresh token",
    });
  });

  test("detects refresh token reuse and revokes the entire token family", async () => {
    const user = await createTestUser();

    try {
      const originalToken = await issueRefreshToken(user.id, testPrisma);

      const rotation = await rotateRefreshToken(originalToken, testPrisma);

      await expect(
        rotateRefreshToken(originalToken, testPrisma)
      ).rejects.toMatchObject({
        statusCode: 401,
        message: "Refresh token reuse detected. Please log in again.",
      });

      const family = await testPrisma.refreshToken.findMany({
        where: {
          userId: user.id,
        },
      });

      expect(family.length).toBe(2);

      for (const token of family) {
        expect(token.revokedAt).not.toBeNull();
      }

      await expect(
        rotateRefreshToken(rotation.refreshToken, testPrisma)
      ).rejects.toMatchObject({
        statusCode: 401,
      });
    } finally {
      await cleanupUser(user.id);
    }
  });

  test("rejects expired refresh tokens and revokes their family", async () => {
    const user = await createTestUser();

    try {
      const rawToken = generateRefreshToken();
      const familyId = randomUUID();

      await testPrisma.refreshToken.create({
        data: {
          userId: user.id,
          familyId,
          tokenHash: hashRefreshToken(rawToken),
          expiresAt: new Date(Date.now() - 60_000),
        },
      });

      await expect(
        rotateRefreshToken(rawToken, testPrisma)
      ).rejects.toMatchObject({
        statusCode: 401,
        message: "Refresh token is expired or invalid",
      });

      const storedToken = await testPrisma.refreshToken.findUniqueOrThrow({
        where: {
          tokenHash: hashRefreshToken(rawToken),
        },
      });

      expect(storedToken.revokedAt).not.toBeNull();
    } finally {
      await cleanupUser(user.id);
    }
  });

  test("rejects refresh tokens belonging to inactive users", async () => {
    const user = await createTestUser();

    try {
      const token = await issueRefreshToken(user.id, testPrisma);

      await testPrisma.user.update({
        where: { id: user.id },
        data: { isActive: false },
      });

      await expect(
        rotateRefreshToken(token, testPrisma)
      ).rejects.toMatchObject({
        statusCode: 401,
        message: "Refresh token is expired or invalid",
      });

      const storedToken = await testPrisma.refreshToken.findUniqueOrThrow({
        where: {
          tokenHash: hashRefreshToken(token),
        },
      });

      expect(storedToken.revokedAt).not.toBeNull();
    } finally {
      await cleanupUser(user.id);
    }
  });

  test("revokes a refresh token during logout", async () => {
    const user = await createTestUser();

    try {
      const token = await issueRefreshToken(user.id, testPrisma);

      await revokeRefreshToken(token, testPrisma);

      const storedToken = await testPrisma.refreshToken.findUniqueOrThrow({
        where: {
          tokenHash: hashRefreshToken(token),
        },
      });

      expect(storedToken.revokedAt).not.toBeNull();

      await expect(
        rotateRefreshToken(token, testPrisma)
      ).rejects.toMatchObject({
        statusCode: 401,
      });
    } finally {
      await cleanupUser(user.id);
    }
  });

  test("allows repeated logout without throwing an error", async () => {
    const user = await createTestUser();

    try {
      const token = await issueRefreshToken(user.id, testPrisma);

      await revokeRefreshToken(token, testPrisma);
      await revokeRefreshToken(token, testPrisma);

      const storedToken = await testPrisma.refreshToken.findUniqueOrThrow({
        where: {
          tokenHash: hashRefreshToken(token),
        },
      });

      expect(storedToken.revokedAt).not.toBeNull();
    } finally {
      await cleanupUser(user.id);
    }
  });

  test("allows only one successful concurrent refresh and revokes the family on reuse", async () => {
    const user = await createTestUser();

    try {
      const originalToken = await issueRefreshToken(user.id, testPrisma);

      const results = await Promise.allSettled([
        rotateRefreshToken(originalToken, testPrisma),
        rotateRefreshToken(originalToken, testPrisma),
      ]);

      const successfulResults = results.filter(
        (result) => result.status === "fulfilled"
      );

      const failedResults = results.filter(
        (result) => result.status === "rejected"
      );

      expect(successfulResults.length).toBe(1);
      expect(failedResults.length).toBe(1);

      const family = await testPrisma.refreshToken.findMany({
        where: {
          userId: user.id,
        },
      });

      expect(family.length).toBe(2);

      for (const token of family) {
        expect(token.revokedAt).not.toBeNull();
      }
    } finally {
      await cleanupUser(user.id);
    }
  });
});

