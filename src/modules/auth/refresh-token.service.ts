
import { randomUUID } from "node:crypto";

import { prisma } from "../../config/database";
import { env } from "../../config/env";
import { ApiError } from "../../utils/api-error";
import { generateAccessToken } from "../../utils/jwt";
import {
  generateRefreshToken,
  hashRefreshToken,
} from "../../utils/refresh-token";
type DatabaseClient = typeof prisma;

function getRefreshTokenExpiry() {
  return new Date(
    Date.now() +
      env.REFRESH_TOKEN_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000
  );
}

export async function issueRefreshToken(userId: string, db: DatabaseClient = prisma) {
  const token = generateRefreshToken();
  const tokenHash = hashRefreshToken(token);

  await db.refreshToken.create({
    data: {
      userId,
      familyId: randomUUID(),
      tokenHash,
      expiresAt: getRefreshTokenExpiry(),
    },
  });

  return token;
}

export async function rotateRefreshToken(rawToken: string, db: DatabaseClient = prisma) {
  const tokenHash = hashRefreshToken(rawToken);
  const now = new Date();

  const result = await db.$transaction(async (tx) => {
    const storedToken = await tx.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!storedToken) {
      return { error: "Invalid refresh token" };
    }

    if (storedToken.revokedAt) {
      await tx.refreshToken.updateMany({
        where: {
          familyId: storedToken.familyId,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      return { error: "Refresh token reuse detected. Please log in again." };
    }

    if (storedToken.expiresAt <= now || !storedToken.user.isActive) {
      await tx.refreshToken.updateMany({
        where: {
          familyId: storedToken.familyId,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      return { error: "Refresh token is expired or invalid" };
    }

    const consumed = await tx.refreshToken.updateMany({
      where: {
        id: storedToken.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now },
    });

    if (consumed.count !== 1) {
      await tx.refreshToken.updateMany({
        where: {
          familyId: storedToken.familyId,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      return { error: "Refresh token is no longer valid" };
    }

    const newToken = generateRefreshToken();

    const replacement = await tx.refreshToken.create({
      data: {
        userId: storedToken.userId,
        familyId: storedToken.familyId,
        tokenHash: hashRefreshToken(newToken),
        expiresAt: getRefreshTokenExpiry(),
      },
    });

    await tx.refreshToken.update({
      where: { id: storedToken.id },
      data: { replacedBy: replacement.id },
    });

    const accessToken = generateAccessToken({
      userId: storedToken.user.id,
      role: storedToken.user.role,
      companyId: storedToken.user.companyId,
    });

    return {
      accessToken,
      refreshToken: newToken,
    };
  });

  if ("error" in result && result.error) {
    throw new ApiError(401, result.error);
  }

  return result;
}

export async function revokeRefreshToken(rawToken: string, db: DatabaseClient = prisma) {
  const tokenHash = hashRefreshToken(rawToken);

  await db.refreshToken.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}
