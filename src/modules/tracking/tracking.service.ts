import {
  BookingStatus,
  TripStatus,
} from "../../../generated/prisma/client";
import type { PrismaClient } from "../../../generated/prisma/client";

import { prisma } from "../../config/database";
import {
  coordinatesFrom,
  estimateEtaMinutes,
  haversineKm,
  isStale,
  type Coordinates,
} from "../../utils/geo";

const ACTIVE_BOOKING_STATUSES = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
];

const ACTIVE_TRIP_STATUSES = [TripStatus.SCHEDULED, TripStatus.IN_PROGRESS];

interface TripWithContext {
  id: string;
  origin: string;
  destination: string;
  originLat: number | null;
  originLng: number | null;
  destinationLat: number | null;
  destinationLng: number | null;
  departureAt: Date;
  arrivalAt: Date;
  status: TripStatus;
  driver: {
    id: string;
    licenseNo: string | null;
    user: { name: string | null } | null;
  };
  bookings: { seats: number; passengerId: string }[];
}

export interface TripTrackingSummary {
  id: string;
  origin: string;
  destination: string;
  originCoordinates: Coordinates | null;
  destinationCoordinates: Coordinates | null;
  departureAt: string;
  arrivalAt: string;
  status: TripStatus;
  driver: {
    id: string;
    name: string;
  };
  seatsBooked: number;
  passengerCount: number;
  seatUtilization: number;
  distanceRemainingKm: number | null;
  etaMinutes: number | null;
  etaAt: string | null;
  delayed: boolean;
}

export interface VehicleTrackingSummary {
  id: string;
  registrationNo: string;
  make: string | null;
  model: string | null;
  capacity: number;
  isActive: boolean;
  position: Coordinates | null;
  lastLocationAt: string | null;
  stale: boolean;
  activeTrip: TripTrackingSummary | null;
}

export interface FleetSnapshot {
  generatedAt: string;
  vehicles: VehicleTrackingSummary[];
  summary: {
    totalVehicles: number;
    trackedVehicles: number;
    staleVehicles: number;
    activeTrips: number;
    delayedTrips: number;
  };
}

const round = (value: number) => Math.round(value * 10) / 10;

function driverName(driver: TripWithContext["driver"]): string {
  return driver.user?.name ?? driver.licenseNo ?? "Unassigned driver";
}

function buildTripSummary(
  trip: TripWithContext,
  vehicleCapacity: number,
  position: Coordinates | null
): TripTrackingSummary {
  const destinationCoordinates = coordinatesFrom(
    trip.destinationLat,
    trip.destinationLng
  );

  const distanceRemainingKm =
    position && destinationCoordinates
      ? round(haversineKm(position, destinationCoordinates))
      : null;

  const etaMinutes =
    position && destinationCoordinates
      ? Math.ceil(estimateEtaMinutes(position, destinationCoordinates))
      : null;

  const etaAt =
    etaMinutes != null
      ? new Date(Date.now() + etaMinutes * 60_000).toISOString()
      : null;

  const delayed = etaAt != null && new Date(etaAt) > trip.arrivalAt;

  const seatsBooked = trip.bookings.reduce(
    (total, booking) => total + booking.seats,
    0
  );

  const passengerCount = new Set(
    trip.bookings.map((booking) => booking.passengerId)
  ).size;

  return {
    id: trip.id,
    origin: trip.origin,
    destination: trip.destination,
    originCoordinates: coordinatesFrom(trip.originLat, trip.originLng),
    destinationCoordinates,
    departureAt: trip.departureAt.toISOString(),
    arrivalAt: trip.arrivalAt.toISOString(),
    status: trip.status,
    driver: {
      id: trip.driver.id,
      name: driverName(trip.driver),
    },
    seatsBooked,
    passengerCount,
    seatUtilization:
      vehicleCapacity > 0
        ? Math.min(round(seatsBooked / vehicleCapacity), 1)
        : 0,
    distanceRemainingKm,
    etaMinutes,
    etaAt,
    delayed,
  };
}

function pickActiveTrip(
  current: TripWithContext | undefined,
  candidate: TripWithContext
): TripWithContext {
  if (!current) {
    return candidate;
  }

  const currentInProgress = current.status === TripStatus.IN_PROGRESS;
  const candidateInProgress = candidate.status === TripStatus.IN_PROGRESS;

  if (candidateInProgress !== currentInProgress) {
    return candidateInProgress ? candidate : current;
  }

  return candidate.departureAt < current.departureAt ? candidate : current;
}

export async function getFleetSnapshot(
  companyId: string,
  db: PrismaClient = prisma
): Promise<FleetSnapshot> {
  const [vehicles, trips] = await Promise.all([
    db.vehicle.findMany({
      where: { companyId },
      orderBy: { registrationNo: "asc" },
    }),
    db.trip.findMany({
      where: {
        companyId,
        status: { in: ACTIVE_TRIP_STATUSES },
      },
      include: {
        driver: {
          include: {
            user: { select: { name: true } },
          },
        },
        bookings: {
          where: { status: { in: ACTIVE_BOOKING_STATUSES } },
          select: { seats: true, passengerId: true },
        },
      },
      orderBy: { departureAt: "asc" },
    }),
  ]);

  const tripByVehicle = new Map<string, TripWithContext>();
  for (const trip of trips) {
    tripByVehicle.set(
      trip.vehicleId,
      pickActiveTrip(tripByVehicle.get(trip.vehicleId), trip)
    );
  }

  const vehicleSummaries = vehicles.map((vehicle) => {
    const position = coordinatesFrom(vehicle.currentLat, vehicle.currentLng);
    const trip = tripByVehicle.get(vehicle.id);

    return {
      id: vehicle.id,
      registrationNo: vehicle.registrationNo,
      make: vehicle.make,
      model: vehicle.model,
      capacity: vehicle.capacity,
      isActive: vehicle.isActive,
      position,
      lastLocationAt: vehicle.lastLocationAt?.toISOString() ?? null,
      stale: position != null && isStale(vehicle.lastLocationAt),
      activeTrip: trip
        ? buildTripSummary(trip, vehicle.capacity, position)
        : null,
    } satisfies VehicleTrackingSummary;
  });

  return {
    generatedAt: new Date().toISOString(),
    vehicles: vehicleSummaries,
    summary: {
      totalVehicles: vehicleSummaries.length,
      trackedVehicles: vehicleSummaries.filter((v) => v.position != null)
        .length,
      staleVehicles: vehicleSummaries.filter((v) => v.stale).length,
      activeTrips: vehicleSummaries.filter((v) => v.activeTrip != null).length,
      delayedTrips: vehicleSummaries.filter((v) => v.activeTrip?.delayed)
        .length,
    },
  };
}

export async function getMyRide(
  userId: string,
  companyId: string,
  db: PrismaClient = prisma
) {
  const booking = await db.booking.findFirst({
    where: {
      passengerId: userId,
      status: { in: ACTIVE_BOOKING_STATUSES },
      trip: {
        companyId,
        status: { in: ACTIVE_TRIP_STATUSES },
      },
    },
    include: {
      trip: {
        include: {
          vehicle: true,
          driver: {
            include: {
              user: { select: { name: true } },
            },
          },
          bookings: {
            where: { status: { in: ACTIVE_BOOKING_STATUSES } },
            select: { seats: true, passengerId: true },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!booking) {
    return null;
  }

  const { trip } = booking;
  const position = coordinatesFrom(
    trip.vehicle.currentLat,
    trip.vehicle.currentLng
  );

  return {
    bookingId: booking.id,
    seats: booking.seats,
    bookingStatus: booking.status,
    trip: buildTripSummary(trip, trip.vehicle.capacity, position),
    vehicle: {
      id: trip.vehicle.id,
      registrationNo: trip.vehicle.registrationNo,
      make: trip.vehicle.make,
      model: trip.vehicle.model,
      capacity: trip.vehicle.capacity,
      position,
      lastLocationAt: trip.vehicle.lastLocationAt?.toISOString() ?? null,
      stale: position != null && isStale(trip.vehicle.lastLocationAt),
    },
  };
}
