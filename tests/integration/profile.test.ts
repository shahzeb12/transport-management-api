import { afterAll, describe, expect, test } from "bun:test";
import { testPrisma } from "./test-database";
import { changePassword, updateProfile } from "../../src/modules/auth/auth.service";
import { hashPassword } from "../../src/utils/password";

describe("Profile management", () => {
  const suffix = crypto.randomUUID();
  const email = `profile-${suffix}@example.test`;
  let userId: string;

  afterAll(async () => {
    if (userId) {
      await testPrisma.refreshToken.deleteMany({ where: { userId } });
      await testPrisma.user.deleteMany({ where: { id: userId } });
    }
    await testPrisma.$disconnect();
  });

  test("updates the display name", async () => {
    const user = await testPrisma.user.create({
      data: {
        name: "Before Name",
        email,
        passwordHash: await hashPassword("Password123!"),
      },
    });
    userId = user.id;

    const updated = await updateProfile(
      userId,
      { name: "After Name" },
      testPrisma,
    );

    expect(updated.name).toBe("After Name");
    expect(updated.id).toBe(userId);
  });

  test("rejects a wrong current password", async () => {
    await expect(
      changePassword(
        userId,
        { currentPassword: "WrongPassword1!", newPassword: "NewPassword123!" },
        testPrisma,
      ),
    ).rejects.toMatchObject({
      statusCode: 401,
      message: "Current password is incorrect",
    });
  });

  test("changes the password and revokes refresh tokens", async () => {
    await testPrisma.refreshToken.create({
      data: {
        userId,
        tokenHash: `hash-${suffix}`,
        familyId: `family-${suffix}`,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });

    await changePassword(
      userId,
      { currentPassword: "Password123!", newPassword: "NewPassword123!" },
      testPrisma,
    );

    const user = await testPrisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    const { comparePassword } = await import("../../src/utils/password");

    expect(await comparePassword("NewPassword123!", user.passwordHash!)).toBe(true);
    expect(await comparePassword("Password123!", user.passwordHash!)).toBe(false);

    const activeTokens = await testPrisma.refreshToken.count({
      where: { userId, revokedAt: null },
    });
    expect(activeTokens).toBe(0);
  });

  test("rejects password change for anonymized accounts", async () => {
    const anonymized = await testPrisma.user.create({
      data: {
        name: null,
        email: null,
        passwordHash: null,
        anonymizedAt: new Date(),
        isActive: false,
      },
    });

    try {
      await expect(
        changePassword(
          anonymized.id,
          { currentPassword: "x", newPassword: "NewPassword123!" },
          testPrisma,
        ),
      ).rejects.toMatchObject({
        statusCode: 400,
      });
    } finally {
      await testPrisma.user.delete({ where: { id: anonymized.id } });
    }
  });
});
