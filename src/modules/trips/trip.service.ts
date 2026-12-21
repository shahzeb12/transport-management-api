import { Prisma, TripStatus } from "../../../generated/prisma/client";

import type { PrismaClient } from "../../../generated/prisma/client";

import { prisma } from "../../config/database";
import { ApiError } from "../../utils/api-error";

import type {
  CreateTripInput,
  GetTripsQuery,
  UpdateTripInput,
} from "./trip.validation";

export function buildTripsWhere(companyId: string, query: GetTripsQuery) {
  const { search, status, driverId, vehicleId } = query;

  return {
    companyId,
    ...(status ? { status } : {}),
    ...(driverId ? { driverId } : {}),
    ...(vehicleId ? { vehicleId } : {}),
    ...(search
      ? {
          OR: [
            {
              origin: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              destination: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };
}

export async function createTrip(
  input: CreateTripInput,
  currentUser: { companyId: string | null },
  db: PrismaClient = prisma,
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const companyId = currentUser.companyId;

  return db.$transaction(async (tx) => {
    // Lock the driver first to prevent concurrent assignments.
    const lockedDrivers = await tx.$queryRaw<{ id: string }[]>`
      SELECT id
      FROM drivers
      WHERE id = ${input.driverId}
      FOR UPDATE
    `;

    if (lockedDrivers.length === 0) {
      throw new ApiError(404, "Driver not found");
    }

    // Lock the vehicle second. All trip creation requests use this order.
    const lockedVehicles = await tx.$queryRaw<{ id: string }[]>`
      SELECT id
      FROM vehicles
      WHERE id = ${input.vehicleId}
      FOR UPDATE
    `;

    if (lockedVehicles.length === 0) {
      throw new ApiError(404, "Vehicle not found");
    }

    // Validate the driver within the authenticated company.
    const driver = await tx.driver.findFirst({
      where: {
        id: input.driverId,
        companyId,
      },
    });

    if (!driver) {
      throw new ApiError(404, "Driver not found in your company");
    }

    if (!driver.isAvailable) {
      throw new ApiError(409, "Driver is not available");
    }

    // Validate the vehicle within the authenticated company.
    const vehicle = await tx.vehicle.findFirst({
      where: {
        id: input.vehicleId,
        companyId,
      },
    });

    if (!vehicle) {
      throw new ApiError(404, "Vehicle not found in your company");
    }

    if (!vehicle.isActive) {
      throw new ApiError(400, "Vehicle is not active");
    }

    // Check overlapping trips for the driver and vehicle.
    const overlappingTrip = await tx.trip.findFirst({
      where: {
        companyId,
        status: {
          not: TripStatus.CANCELLED,
        },
        departureAt: {
          lt: input.arrivalAt,
        },
        arrivalAt: {
          gt: input.departureAt,
        },
        OR: [{ driverId: input.driverId }, { vehicleId: input.vehicleId }],
      },
      select: {
        id: true,
        driverId: true,
        vehicleId: true,
      },
    });

    if (overlappingTrip) {
      if (overlappingTrip.driverId === input.driverId) {
        throw new ApiError(409, "Driver already has an overlapping trip");
      }

      throw new ApiError(409, "Vehicle already has an overlapping trip");
    }

    return tx.trip.create({
      data: {
        companyId,
        driverId: input.driverId,
        vehicleId: input.vehicleId,
        origin: input.origin,
        destination: input.destination,
        originLat: input.originLat,
        originLng: input.originLng,
        destinationLat: input.destinationLat,
        destinationLng: input.destinationLng,
        departureAt: input.departureAt,
        arrivalAt: input.arrivalAt,
      },
      include: {
        driver: true,
        vehicle: true,
      },
    });
  });
}

export async function getTrips(
  query: GetTripsQuery,
  currentUser: { companyId: string | null },
  db: PrismaClient = prisma,
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const { page, limit } = query;

  const where = buildTripsWhere(currentUser.companyId, query);

  const [trips, total] = await Promise.all([
    db.trip.findMany({
      where,
      include: {
        driver: {
          select: {
            id: true,
            licenseNo: true,
            licenseType: true,
          },
        },
        vehicle: {
          select: {
            id: true,
            registrationNo: true,
            make: true,
            model: true,
            capacity: true,
          },
        },
      },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: {
        departureAt: "asc",
      },
    }),

    db.trip.count({ where }),
  ]);

  return {
    trips,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getTripById(
  tripId: string,
  currentUser: { companyId: string | null },
  db: PrismaClient = prisma,
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const trip = await db.trip.findFirst({
    where: {
      id: tripId,
      companyId: currentUser.companyId,
    },
    include: {
      driver: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      },
      vehicle: true,
      bookings: {
        include: {
          passenger: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      },
    },
  });

  if (!trip) {
    throw new ApiError(404, "Trip not found");
  }

  return trip;
}

export async function updateTrip(
  tripId: string,
  input: UpdateTripInput,
  currentUser: { companyId: string | null },
  db: PrismaClient = prisma,
) {
  if (!currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const companyId = currentUser.companyId;

  return db.$transaction(async (tx) => {
    const lockedTrips = await tx.$queryRaw<{ id: string }[]>`
      SELECT id
      FROM trips
      WHERE id = ${tripId}
        AND "companyId" = ${companyId}
      FOR UPDATE
    `;

    if (lockedTrips.length === 0) {
      throw new ApiError(404, "Trip not found");
    }

    const existingTrip = await tx.trip.findFirst({
      where: {
        id: tripId,
        companyId,
      },
    });

    if (!existingTrip) {
      throw new ApiError(404, "Trip not found");
    }

    await tx.$queryRaw`
    SELECT id
    FROM drivers
    WHERE id = ${existingTrip.driverId}
    FOR UPDATE
  `;

    await tx.$queryRaw`
    SELECT id
    FROM vehicles
    WHERE id = ${existingTrip.vehicleId}
    FOR UPDATE
  `;

    const departureAt = input.departureAt ?? existingTrip.departureAt;
    const arrivalAt = input.arrivalAt ?? existingTrip.arrivalAt;

    if (arrivalAt <= departureAt) {
      throw new ApiError(400, "Arrival time must be later than departure time");
    }

    if (input.status && input.status !== existingTrip.status) {
      const allowedTransitions: Record<TripStatus, TripStatus[]> = {
        [TripStatus.SCHEDULED]: [TripStatus.IN_PROGRESS, TripStatus.CANCELLED],
        [TripStatus.IN_PROGRESS]: [TripStatus.COMPLETED, TripStatus.CANCELLED],
        [TripStatus.COMPLETED]: [],
        [TripStatus.CANCELLED]: [],
      };

      if (!allowedTransitions[existingTrip.status].includes(input.status)) {
        throw new ApiError(
          400,
          `Cannot change trip status from ${existingTrip.status} to ${input.status}`,
        );
      }
    }

    const scheduleChanged =
      input.departureAt !== undefined || input.arrivalAt !== undefined;

    if (scheduleChanged) {
      const overlappingTrip = await tx.trip.findFirst({
        where: {
          companyId,
          id: { not: tripId },
          status: { not: TripStatus.CANCELLED },
          departureAt: { lt: arrivalAt },
          arrivalAt: { gt: departureAt },
          OR: [
            { driverId: existingTrip.driverId },
            { vehicleId: existingTrip.vehicleId },
          ],
        },
        select: {
          driverId: true,
          vehicleId: true,
        },
      });

      if (overlappingTrip) {
        if (overlappingTrip.driverId === existingTrip.driverId) {
          throw new ApiError(409, "Driver already has an overlapping trip");
        }

        throw new ApiError(409, "Vehicle already has an overlapping trip");
      }
    }

    return tx.trip.update({
      where: { id: tripId },
      data: input,
      include: {
        driver: true,
        vehicle: true,
      },
    });
  });
}
