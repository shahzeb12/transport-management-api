import type { PrismaClient } from "../../generated/prisma/client";

export async function seedBookings(prisma: PrismaClient) {
  console.log("Seeding bookings...");

  const bookingData = [
    {
      origin: "Karachi",
      destination: "Hyderabad",
      departureAt: new Date("2027-01-10T08:00:00Z"),
      passengerEmail: "passenger.alpha@example.com",
      seats: 2,
      status: "CONFIRMED" as const,
    },
    {
      origin: "Karachi",
      destination: "Lahore",
      departureAt: new Date("2027-01-11T06:00:00Z"),
      passengerEmail: "passenger.alpha@example.com",
      seats: 1,
      status: "PENDING" as const,
    },
    {
      origin: "Lahore",
      destination: "Islamabad",
      departureAt: new Date("2027-01-10T09:00:00Z"),
      passengerEmail: "passenger.beta@example.com",
      seats: 2,
      status: "CONFIRMED" as const,
    },
    {
      origin: "Islamabad",
      destination: "Peshawar",
      departureAt: new Date("2027-01-11T07:00:00Z"),
      passengerEmail: "passenger.beta@example.com",
      seats: 1,
      status: "PENDING" as const,
    },
  ];

  for (const booking of bookingData) {
    const trip = await prisma.trip.findFirst({
      where: {
        origin: booking.origin,
        destination: booking.destination,
        departureAt: booking.departureAt,
      },
    });

    const passenger = await prisma.user.findUnique({
      where: { email: booking.passengerEmail },
    });

    if (!trip || !passenger || passenger.companyId !== trip.companyId) {
      throw new Error(
        `Missing trip or tenant-matched passenger for ${booking.origin} - 
${booking.destination}`
      );
    }

    const existingBooking = await prisma.booking.findFirst({
      where: {
        tripId: trip.id,
        passengerId: passenger.id,
      },
    });

    if (existingBooking) {
      await prisma.booking.update({
        where: { id: existingBooking.id },
        data: {
          seats: booking.seats,
          status: booking.status,
        },
      });
    } else {
      await prisma.booking.create({
        data: {
          tripId: trip.id,
          passengerId: passenger.id,
          seats: booking.seats,
          status: booking.status,
        },
      });
    }
  }

  console.log("Bookings ready.");
}

