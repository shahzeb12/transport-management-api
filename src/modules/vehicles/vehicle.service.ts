import { prisma } from "../../config/database";
import type { PrismaClient } from "../../../generated/prisma/client";
import { ApiError } from "../../utils/api-error";
import { publishFleetEvent } from "../tracking/tracking.events";
import type {
  CreateVehicleInput,
  GetVehiclesQuery,
  UpdateVehicleInput,
} from "./vehicle.validation";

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
  },
  db: PrismaClient = prisma
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const { page, limit, search, isActive } = query;

  const where = buildVehiclesWhere(currentUser.companyId, query);

  const [vehicles, total] = await Promise.all([
    db.vehicle.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: "desc" },
    }),
    db.vehicle.count({ where }),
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
  },
  db: PrismaClient = prisma
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const existingVehicle = await db.vehicle.findUnique({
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

  return db.vehicle.create({
    data: {
      ...input,
      companyId: currentUser.companyId,
    },
  });
}

export async function updateVehicle(
  vehicleId: string,
  input: UpdateVehicleInput,
  currentUser: {
    companyId: string | null;
  },
  db: PrismaClient = prisma
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const existingVehicle = await db.vehicle.findFirst({
    where: {
      id: vehicleId,
      companyId: currentUser.companyId,
    },
  });

  if (!existingVehicle) {
    throw new ApiError(404, "Vehicle not found");
  }

  if (
    input.registrationNo &&
    input.registrationNo !== existingVehicle.registrationNo
  ) {
    const duplicateVehicle = await db.vehicle.findFirst({
      where: {
        companyId: currentUser.companyId,
        registrationNo: input.registrationNo,
        NOT: {
          id: vehicleId,
        },
      },
    });

    if (duplicateVehicle) {
      throw new ApiError(
        409,
        "A vehicle with this registration number already exists"
      );
    }
  }

   const result = await db.vehicle.updateMany({
    where: {
      id: vehicleId,
      companyId: currentUser.companyId,
    },
    data: input,
  });

  if (result.count === 0) {
    throw new ApiError(404, "Vehicle not found");
  }

  return db.vehicle.findFirstOrThrow({
    where: {
      id: vehicleId,
      companyId: currentUser.companyId,
    },
  });

}

export async function updateVehicleLocation(
  vehicleId: string,
  input: { lat: number; lng: number },
  currentUser: {
    companyId: string | null;
  },
  db: PrismaClient = prisma
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const vehicle = await db.vehicle.findFirst({
    where: {
      id: vehicleId,
      companyId: currentUser.companyId,
    },
  });

  if (!vehicle) {
    throw new ApiError(404, "Vehicle not found");
  }

  const lastLocationAt = new Date();

  const updatedVehicle = await db.vehicle.update({
    where: { id: vehicleId },
    data: {
      currentLat: input.lat,
      currentLng: input.lng,
      lastLocationAt,
    },
  });

  void publishFleetEvent(currentUser.companyId, {
    type: "vehicle:location",
    vehicleId: updatedVehicle.id,
    registrationNo: updatedVehicle.registrationNo,
    lat: input.lat,
    lng: input.lng,
    at: lastLocationAt.toISOString(),
  }).catch((error) => {
    console.error("Failed to publish fleet location event:", error);
  });

  return updatedVehicle;
}

export async function getVehicleById(
  vehicleId: string,
  currentUser: {
    companyId: string | null;
  },
  db: PrismaClient = prisma
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const vehicle = await db.vehicle.findFirst({
    where: {
      id: vehicleId,
      companyId: currentUser.companyId,
    },
    include: {
      trips: {
        select: {
          id: true,
          origin: true,
          destination: true,
          departureAt: true,
          arrivalAt: true,
          status: true,
        },
        orderBy: {
          departureAt: "desc",
        },
        take: 10,
      },
    },
  });

  if (!vehicle) {
    throw new ApiError(404, "Vehicle not found");
  }

  return vehicle;
}
