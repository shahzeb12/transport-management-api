import type { PrismaClient } from "../../../generated/prisma/client";
import { prisma } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import type {
  CreateDriverInput,
  GetDriversQuery,
  UpdateDriverInput
} from "./driver.validation";

export function buildDriversWhere(
  companyId: string,
  query: Pick<GetDriversQuery, "search" | "isAvailable">
) {
  const { search, isAvailable } = query;

  return {
    companyId,
    ...(isAvailable !== undefined ? { isAvailable } : {}),
    ...(search
      ? {
          OR: [
            {
              licenseNo: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              licenseType: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };
}

export async function getDrivers(
  query: GetDriversQuery,
  currentUser: { companyId: string | null },
  db: PrismaClient = prisma
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const { page, limit } = query;
  const where = buildDriversWhere(currentUser.companyId, query);

  const [drivers, total] = await Promise.all([
    db.driver.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
    }),
    db.driver.count({ where }),
  ]);

  return {
    drivers,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function createDriver(
  input: CreateDriverInput,
  currentUser: { companyId: string | null },
  db: PrismaClient = prisma
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const existingDriver = await db.driver.findUnique({
    where: {
      companyId_licenseNo: {
        companyId: currentUser.companyId,
        licenseNo: input.licenseNo,
      },
    },
  });

  if (existingDriver) {
    throw new ApiError(409, "A driver with this license number already exists");
  }

  if (input.userId) {
    const existingUser = await db.user.findUnique({
      where: { id: input.userId },
    });

    if (!existingUser) {
      throw new ApiError(404, "User not found");
    }

    if (existingUser.companyId !== currentUser.companyId) {
      throw new ApiError(403, "User does not belong to your company");
    }
    
    if (existingUser.role !== "DRIVER") {
  throw new ApiError(400, "Linked user must have the DRIVER role");
}

if (!existingUser.isActive) {
  throw new ApiError(400, "Cannot link an inactive user");
}

    const existingLink = await db.driver.findUnique({
      where: { userId: input.userId },
    });

    if (existingLink) {
      throw new ApiError(409, "User is already linked to a driver");
    }
  }

  return db.driver.create({
    data: {
      ...input,
      companyId: currentUser.companyId,
    },
  });
}

export async function updateDriver(
  driverId: string,
  input: UpdateDriverInput,
  currentUser: { companyId: string | null },
  db: PrismaClient = prisma
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const existingDriver = await db.driver.findFirst({
    where: {
      id: driverId,
      companyId: currentUser.companyId,
    },
  });

  if (!existingDriver) {
    throw new ApiError(404, "Driver not found");
  }

  if (input.licenseNo && input.licenseNo !== existingDriver.licenseNo) {
    const duplicateDriver = await db.driver.findUnique({
      where: {
        companyId_licenseNo: {
          companyId: currentUser.companyId,
          licenseNo: input.licenseNo,
        },
      },
    });

    if (duplicateDriver) {
      throw new ApiError(409, "A driver with this license number already exists");
    }
  }

  return db.driver.update({
    where: { id: driverId },
    data: input,
  });
}

export async function getDriverById(
  driverId: string,
  currentUser: { companyId: string | null },
  db: PrismaClient = prisma
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const driver = await db.driver.findFirst({
    where: {
      id: driverId,
      companyId: currentUser.companyId,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
        },
      },
      trips: {
        select: {
          id: true,
          origin: true,
          destination: true,
          departureAt: true,
          status: true,
        },
        orderBy: {
          departureAt: "desc",
        },
        take: 10,
      },
    },
  });

  if (!driver) {
    throw new ApiError(404, "Driver not found");
  }

  return driver;
}
