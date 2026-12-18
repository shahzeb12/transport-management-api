import type { PrismaClient } from "../../../generated/prisma/client";
import { prisma } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import type { GetUsersQuery } from "./user.validation";

export function buildUsersWhere(
  currentUser: {
    userId: string;
    role: string;
    companyId: string | null;
  },
  search?: string
) {
  if (currentUser.role === "COMPANY_ADMIN" && !currentUser.companyId) {
    throw new ApiError(
      403,
      "Company administrator is not assigned to a company"
    );
  }

  return {
    ...(currentUser.role === "COMPANY_ADMIN"
      ? { companyId: currentUser.companyId }
      : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { email: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
}

export async function getUsers(
  query: GetUsersQuery,
  currentUser: {
    userId: string;
    role: string;
    companyId: string | null;
  }
) {
  const { page, limit, search } = query;
if (currentUser.role === "COMPANY_ADMIN" && !currentUser.companyId) {
  throw new ApiError(
    403,
    "Company administrator is not assigned to a company"
  );
}

  const where = buildUsersWhere(currentUser, search);

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        companyId: true,
        createdAt: true,
      },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: {
        createdAt: "desc",
      },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function anonymizeUser(
  userId: string,
  db: PrismaClient = prisma
) {
  const user = await db.user.findUnique({ where: { id: userId } });

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (user.anonymizedAt) {
    throw new ApiError(409, "Account has already been anonymized");
  }

  const now = new Date();

  return db.$transaction(async (tx) => {
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    });

    await tx.driver.updateMany({
      where: { userId },
      data: {
        licenseNo: null,
        licenseType: null,
        licenseExpiry: null,
        isAvailable: false,
      },
    });

    return tx.user.update({
      where: { id: userId },
      data: {
        name: null,
        email: null,
        passwordHash: null,
        anonymizedAt: now,
        isActive: false,
      },
      select: {
        id: true,
        anonymizedAt: true,
        isActive: true,
      },
    });
  });
}

export async function exportUser(
  userId: string,
  db: PrismaClient = prisma
) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      companyId: true,
      isActive: true,
      anonymizedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const [bookings, driver] = await Promise.all([
    db.booking.findMany({
      where: { passengerId: userId },
      select: {
        id: true,
        seats: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        trip: {
          select: {
            id: true,
            origin: true,
            destination: true,
            departureAt: true,
            arrivalAt: true,
            status: true,
            vehicle: {
              select: {
                registrationNo: true,
                make: true,
                model: true,
                capacity: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.driver.findFirst({
      where: { userId },
      select: {
        id: true,
        licenseNo: true,
        licenseType: true,
        licenseExpiry: true,
        isAvailable: true,
        createdAt: true,
        updatedAt: true,
        trips: {
          select: {
            id: true,
            origin: true,
            destination: true,
            departureAt: true,
            arrivalAt: true,
            status: true,
          },
          orderBy: { departureAt: "desc" },
        },
      },
    }),
  ]);

  return { user, bookings, driver };
}
