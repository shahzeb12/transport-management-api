import type { PrismaClient } from "../../generated/prisma/client";

export async function seedTrips(
  prisma: PrismaClient,
  companies: {
    companyA: { id: string };
    companyB: { id: string };
  }
) {
  console.log("Seeding trips...");

  const tripData = [
    {
      companyId: companies.companyA.id,
      registrationNo: "ABC-123",
      licenseNo: "ALPHA-DL-001",
      origin: "Karachi",
      destination: "Hyderabad",
      departureAt: new Date("2027-01-10T08:00:00Z"),
      arrivalAt: new Date("2027-01-10T10:00:00Z"),
    },
    {
      companyId: companies.companyA.id,
      registrationNo: "ABC-123",
      licenseNo: "ALPHA-DL-002",
      origin: "Karachi",
      destination: "Lahore",
      departureAt: new Date("2027-01-11T06:00:00Z"),
      arrivalAt: new Date("2027-01-11T18:00:00Z"),
    },
    {
      companyId: companies.companyB.id,
      registrationNo: "ABC-123",
      licenseNo: "BETA-DL-001",
      origin: "Lahore",
      destination: "Islamabad",
      departureAt: new Date("2027-01-10T09:00:00Z"),
      arrivalAt: new Date("2027-01-10T13:00:00Z"),
    },
    {
      companyId: companies.companyB.id,
      registrationNo: "ABC-123",
      licenseNo: "BETA-DL-002",
      origin: "Islamabad",
      destination: "Peshawar",
      departureAt: new Date("2027-01-11T07:00:00Z"),
      arrivalAt: new Date("2027-01-11T10:00:00Z"),
    },
  ];

  for (const trip of tripData) {
    console.log("Processing trip:", trip.origin, "->", trip.destination, "Company:", trip.companyId);
    const vehicle = await prisma.vehicle.findUnique({
      where: {
        companyId_registrationNo: {
          companyId: trip.companyId,
          registrationNo: trip.registrationNo,
        },
      },
    });

    const driver = await prisma.driver.findUnique({
      where: {
        companyId_licenseNo: {
          companyId: trip.companyId,
          licenseNo: trip.licenseNo,
        },
      },
    });

    if (!vehicle || !driver) {
      throw new Error(
        `Missing vehicle or driver for company ${trip.companyId}`
      );
    }

    const existingTrip = await prisma.trip.findFirst({
      where: {
        companyId: trip.companyId,
        origin: trip.origin,
        destination: trip.destination,
        departureAt: trip.departureAt,
      },
    });

    if (existingTrip) {
      await prisma.trip.update({
        where: { id: existingTrip.id },
        data: {
          driverId: driver.id,
          vehicleId: vehicle.id,
          arrivalAt: trip.arrivalAt,
        },
      });
    } else {
      await prisma.trip.create({
  data: {
    companyId: trip.companyId,
    origin: trip.origin,
    destination: trip.destination,
    departureAt: trip.departureAt,
    arrivalAt: trip.arrivalAt,
    driverId: driver.id,
    vehicleId: vehicle.id,
  },
});
    }
  }

  console.log("Trips ready.");
}
