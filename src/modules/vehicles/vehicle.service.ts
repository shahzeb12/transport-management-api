import { prisma } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import type { CreateVehicleInput, GetVehiclesQuery } from 
"./vehicle.validation";

export function buildVehiclesWhere(
  companyId: string,
  query: Pick<GetVehiclesQuery, "search" | "isActive">
) {
  const { search, isActive } = query;

  return {
    companyId,
    ...(isActive !== undefined ? { isActive } : {}),
    ...(search
      ? {
          OR: [
            {
              registrationNo: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              make: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              model: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };
}

export async function getVehicles(
  query: GetVehiclesQuery,
  currentUser: {
    companyId: string | null;
  }
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const { page, limit, search, isActive } = query;

  const where = buildVehiclesWhere(currentUser.companyId, query);

  const [vehicles, total] = await Promise.all([
    prisma.vehicle.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
    }),
    prisma.vehicle.count({ where }),
  ]);

  return {
    vehicles,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function createVehicle(
  input: CreateVehicleInput,
  currentUser: {
    companyId: string | null;
  }
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const existingVehicle = await prisma.vehicle.findUnique({
    where: {
      companyId_registrationNo: {
        companyId: currentUser.companyId,
        registrationNo: input.registrationNo,
      },
    },
  });

  if (existingVehicle) {
    throw new ApiError(
      409,
      "A vehicle with this registration number already exists"
    );
  }

  return prisma.vehicle.create({
    data: {
      ...input,
      companyId: currentUser.companyId,
    },
  });
}
