import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import express from "express";
import request from "supertest";
import { randomUUID } from "node:crypto";

import { createAuthenticate } from "../../src/middleware/auth.middleware";
import {
  createAnonymizeMeController,
  createExportMeController,
} from "../../src/modules/users/user.controller";
import { anonymizeUser } from "../../src/modules/users/user.service";
import {
  issueRefreshToken,
  rotateRefreshToken,
} from "../../src/modules/auth/refresh-token.service";
import { generateAccessToken } from "../../src/utils/jwt";
import { errorMiddleware } from "../../src/middleware/error.middleware";
import { testPrisma } from "./test-database";

const app = express();

app.use(express.json());
app.delete(
  "/me",
  createAuthenticate(testPrisma),
  createAnonymizeMeController(testPrisma),
);
app.get(
  "/me/export",
  createAuthenticate(testPrisma),
  createExportMeController(testPrisma),
);
app.use(errorMiddleware);

describe("GDPR endpoints", () => {
  const suffix = randomUUID();
  let companyId: string;
  let driverId: string;
  let vehicleId: string;
  let tripId: string;
  let subjectId: string;
  let otherPassengerId: string;
  let subjectAccessToken: string;
  let otherAccessToken: string;
  let subjectRefreshToken: string;
  let subjectBookingId: string;
  let otherBookingId: string;

  beforeAll(async () => {
    const company = await testPrisma.company.create({
      data: {
        name: `GDPR Test Company ${suffix}`,
        slug: `gdpr-test-${suffix}`,
      },
    });
    companyId = company.id;

    const subject = await testPrisma.user.create({
      data: {
        companyId,
        name: "GDPR Subject",
        email: `gdpr-subject-${suffix}@example.test`,
        passwordHash: "subject-password-hash",
        role: "PASSENGER",
      },
    });
    subjectId = subject.id;

    const otherPassenger = await testPrisma.user.create({
      data: {
        companyId,
        name: "GDPR Other Passenger",
        email: `gdpr-other-${suffix}@example.test`,
        passwordHash: "other-password-hash",
        role: "PASSENGER",
      },
    });
    otherPassengerId = otherPassenger.id;

    const driver = await testPrisma.driver.create({
      data: {
        companyId,
        userId: subjectId,
        licenseNo: `GDPR-LIC-${suffix}`,
        licenseType: "HTV",
        licenseExpiry: new Date("2030-01-01T00:00:00.000Z"),
      },
    });
    driverId = driver.id;

    const vehicle = await testPrisma.vehicle.create({
      data: {
        companyId,
        registrationNo: `GDPR-VEH-${suffix}`,
        capacity: 30,
      },
    });
    vehicleId = vehicle.id;

    const departureAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const arrivalAt = new Date(departureAt.getTime() + 4 * 60 * 60 * 1000);

    const trip = await testPrisma.trip.create({
      data: {
        companyId,
        driverId,
        vehicleId,
        origin: "Karachi",
        destination: "Hyderabad",
        departureAt,
        arrivalAt,
      },
    });
    tripId = trip.id;

    const subjectBooking = await testPrisma.booking.create({
      data: { tripId, passengerId: subjectId, seats: 1 },
    });
    subjectBookingId = subjectBooking.id;

    const otherBooking = await testPrisma.booking.create({
      data: { tripId, passengerId: otherPassengerId, seats: 1 },
    });
    otherBookingId = otherBooking.id;

    subjectRefreshToken = await issueRefreshToken(subjectId, testPrisma);

    subjectAccessToken = generateAccessToken({
      userId: subject.id,
      role: subject.role,
      companyId: subject.companyId,
    });
    otherAccessToken = generateAccessToken({
      userId: otherPassenger.id,
      role: otherPassenger.role,
      companyId: otherPassenger.companyId,
    });
  });

  afterAll(async () => {
    if (companyId) {
      await testPrisma.booking.deleteMany({ where: { tripId } });
      await testPrisma.trip.deleteMany({ where: { id: tripId } });
      await testPrisma.vehicle.deleteMany({ where: { id: vehicleId } });
      await testPrisma.driver.deleteMany({ where: { id: driverId } });
      await testPrisma.user.deleteMany({
        where: { id: { in: [subjectId, otherPassengerId] } },
      });
      await testPrisma.company.deleteMany({ where: { id: companyId } });
    }

    await testPrisma.$disconnect();
  });

  test("DELETE /me returns 401 without authentication", async () => {
    const response = await request(app).delete("/me");

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  test("GET /me/export returns 401 without authentication", async () => {
    const response = await request(app).get("/me/export");

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  test("GET /me/export returns personal data without secrets", async () => {
    const response = await request(app)
      .get("/me/export")
      .set("Authorization", `Bearer ${otherAccessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe("Personal data exported successfully");

    const data = response.body.data;
    expect(data.user.id).toBe(otherPassengerId);
    expect(data.user.email).toBe(`gdpr-other-${suffix}@example.test`);
    expect(data.driver).toBeNull();

    expect(Array.isArray(data.bookings)).toBe(true);
    expect(data.bookings).toHaveLength(1);
    expect(data.bookings[0].id).toBe(otherBookingId);
    expect(data.bookings[0].trip.vehicle.registrationNo).toBe(
      `GDPR-VEH-${suffix}`,
    );

    const rawBody = JSON.stringify(response.body);
    expect(rawBody).not.toContain("passwordHash");
    expect(rawBody).not.toContain("tokenHash");
    expect(rawBody).not.toContain("subject-password-hash");
    expect(rawBody).not.toContain("other-password-hash");
  });

  test("GET /me/export returns only the authenticated user's bookings", async () => {
    const response = await request(app)
      .get("/me/export")
      .set("Authorization", `Bearer ${otherAccessToken}`);

    expect(response.status).toBe(200);

    const bookingIds = response.body.data.bookings.map(
      (booking: { id: string }) => booking.id,
    );
    expect(bookingIds).toContain(otherBookingId);
    expect(bookingIds).not.toContain(subjectBookingId);
  });

  test("DELETE /me anonymizes the account and strips personal data", async () => {
    const response = await request(app)
      .delete("/me")
      .set("Authorization", `Bearer ${subjectAccessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe("Account anonymized successfully");
    expect(response.body.data.id).toBe(subjectId);
    expect(response.body.data.isActive).toBe(false);
    expect(response.body.data.anonymizedAt).toBeTruthy();

    const user = await testPrisma.user.findUniqueOrThrow({
      where: { id: subjectId },
    });
    expect(user.name).toBeNull();
    expect(user.email).toBeNull();
    expect(user.passwordHash).toBeNull();
    expect(user.isActive).toBe(false);
    expect(user.anonymizedAt).not.toBeNull();

    const driver = await testPrisma.driver.findUniqueOrThrow({
      where: { id: driverId },
    });
    expect(driver.licenseNo).toBeNull();
    expect(driver.licenseType).toBeNull();
    expect(driver.licenseExpiry).toBeNull();
    expect(driver.isAvailable).toBe(false);

    const refreshTokens = await testPrisma.refreshToken.findMany({
      where: { userId: subjectId },
    });
    expect(refreshTokens.length).toBeGreaterThan(0);
    for (const token of refreshTokens) {
      expect(token.revokedAt).not.toBeNull();
    }

    const bookings = await testPrisma.booking.findMany({
      where: { passengerId: subjectId },
    });
    expect(bookings).toHaveLength(1);
    expect(bookings[0].id).toBe(subjectBookingId);
  });

  test("anonymized account cannot use existing access or refresh tokens", async () => {
    const accessResponse = await request(app)
      .get("/me/export")
      .set("Authorization", `Bearer ${subjectAccessToken}`);

    expect(accessResponse.status).toBe(401);

    await expect(
      rotateRefreshToken(subjectRefreshToken, testPrisma),
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  test("rejects a second anonymization attempt", async () => {
    await expect(anonymizeUser(subjectId, testPrisma)).rejects.toMatchObject({
      statusCode: 409,
      message: "Account has already been anonymized",
    });
  });

  test("anonymizes users who are not assigned to a company", async () => {
    const standalone = await testPrisma.user.create({
      data: {
        name: "Standalone GDPR User",
        email: `gdpr-standalone-${suffix}@example.test`,
        passwordHash: "standalone-password-hash",
        role: "PASSENGER",
      },
    });

    try {
      const accessToken = generateAccessToken({
        userId: standalone.id,
        role: standalone.role,
        companyId: standalone.companyId,
      });

      const response = await request(app)
        .delete("/me")
        .set("Authorization", `Bearer ${accessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.id).toBe(standalone.id);

      const updated = await testPrisma.user.findUniqueOrThrow({
        where: { id: standalone.id },
      });
      expect(updated.name).toBeNull();
      expect(updated.email).toBeNull();
      expect(updated.isActive).toBe(false);
    } finally {
      await testPrisma.user.deleteMany({ where: { id: standalone.id } });
    }
  });
});
