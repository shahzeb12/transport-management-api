
import { BookingStatus, TripStatus } from "../../../generated/prisma/client";
import { prisma } from "../../config/database";
import type { PrismaClient } from "../../../generated/prisma/client";
import { ApiError } from "../../utils/api-error";
import type { ListBookingsQuery , CreateBookingInput } from "./booking.validation";
import { calculateAvailableSeats } from "./utils/seat-availability";
import { enqueueBookingConfirmation } from "../../queues/booking-notification.queue";


export async function createBooking(
  passengerId: string,
  companyId: string | null,
  input: CreateBookingInput,
  db: PrismaClient = prisma
) {
  if (!companyId) {
    throw new ApiError(403, "Passenger is not assigned to a company");
  }

  const booking = await db.$transaction(async (tx) => {
    // Lock the trip row so concurrent bookings cannot oversell capacity.
    const lockedTrips = await tx.$queryRaw<{ id: string }[]>`
      SELECT id
      FROM trips
      WHERE id = ${input.tripId}
      FOR UPDATE
    `;

    if (lockedTrips.length === 0) {
      throw new ApiError(404, "Trip not found");
    }

    const trip = await tx.trip.findFirst({
      where: {
        id: input.tripId,
        companyId,
      },
      include: {
        vehicle: {
          select: {
            capacity: true,
            isActive: true,
          },
        },
      },
    });

    if (!trip) {
      throw new ApiError(404, "Trip not found");
    }

    if (trip.status !== TripStatus.SCHEDULED) {
      throw new ApiError(400, "Bookings are only allowed for scheduled trips");
    }

    if (!trip.vehicle.isActive) {
      throw new ApiError(400, "Vehicle is not active");
    }

    const existingBooking = await tx.booking.findFirst({
      where: {
        tripId: trip.id,
        passengerId,
        status: {
          in: [BookingStatus.PENDING, BookingStatus.CONFIRMED],
        },
      },
    });

    if (existingBooking) {
      throw new ApiError(409, "You already have an active booking for this trip");
    }

    const occupiedSeats = await tx.booking.aggregate({
      where: {
        tripId: trip.id,
        status: {
          in: [BookingStatus.PENDING, BookingStatus.CONFIRMED],
        },
      },
      _sum: {
        seats: true,
      },
    });

    const seatsBooked = occupiedSeats._sum.seats ?? 0;
const availableSeats = calculateAvailableSeats(
  trip.vehicle.capacity,
  seatsBooked
);

    if (input.seats > availableSeats) {
      throw new ApiError(
        409,
        `Not enough seats available. Available seats: ${availableSeats}`
      );
    }

    return tx.booking.create({
      data: {
        tripId: trip.id,
        passengerId,
        seats: input.seats,
        status: BookingStatus.PENDING,
      },
    });
  });

  // Booking is committed; notification delivery is best-effort so a Redis
  // outage never rolls back a confirmed reservation.
  try {
    const [trip, passenger] = await Promise.all([
      db.trip.findUnique({
        where: { id: booking.tripId },
        select: {
          origin: true,
          destination: true,
          departureAt: true,
        },
      }),
      db.user.findUnique({
        where: { id: booking.passengerId },
        select: {
          name: true,
          email: true,
        },
      }),
    ]);

    if (trip && passenger) {
      await enqueueBookingConfirmation({
        bookingId: booking.id,
        passengerId: booking.passengerId,
        passengerName: passenger.name ?? "",
        passengerEmail: passenger.email,
        tripId: booking.tripId,
        origin: trip.origin,
        destination: trip.destination,
        departureAt: trip.departureAt.toISOString(),
        seats: booking.seats,
      });
    }
  } catch (error) {
    console.error("Failed to enqueue booking confirmation:", error);
  }

  return booking;
}


export async function getBookings(
  userId: string,
  companyId: string | null,
  role: string,
  query: ListBookingsQuery
) {
  if (!companyId) {
    throw new ApiError(403, "User is not assigned to a company");
  }

  const where = {
    trip: {
      companyId,
    },
    ...(role === "PASSENGER" ? { passengerId: userId } : {}),
    ...(query.status ? { status: query.status } : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: {
        createdAt: "desc",
      },
      include: {
        trip: {
          include: {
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
    }),
    prisma.booking.count({ where }),
  ]);

  return {
    data: bookings,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}



export async function cancelBooking(
  bookingId: string,
  userId: string,
  companyId: string | null,
  role: string
) {
  if (!companyId) {
    throw new ApiError(403, "User is not assigned to a company");
  }

  return prisma.$transaction(async (tx) => {
   const lockedTrips = await tx.$queryRaw<{ id: string }[]>`
  SELECT t.id
  FROM trips t
  INNER JOIN bookings b ON b."tripId" = t.id
  WHERE b.id = ${bookingId}
    AND t."companyId" = ${companyId}
  FOR UPDATE OF t
`;

if (lockedTrips.length === 0) {
  throw new ApiError(404, "Booking not found");
}
    const booking = await tx.booking.findFirst({
      where: {
        id: bookingId,
        trip: {
          companyId,
        },
        ...(role === "PASSENGER" ? { passengerId: userId } : {}),
      },
    });

    if (!booking) {
      throw new ApiError(404, "Booking not found");
    }

    const result = await tx.booking.updateMany({
      where: {
        id: booking.id,
        status: {
          in: [BookingStatus.PENDING, BookingStatus.CONFIRMED],
        },
      },
      data: {
        status: BookingStatus.CANCELLED,
      },
    });

    if (result.count === 0) {
      throw new ApiError(409, "Booking has already been cancelled");
    }

    return tx.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
  });
}


