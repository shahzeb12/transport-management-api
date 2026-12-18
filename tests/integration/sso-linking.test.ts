import { afterAll, describe, expect, test } from "bun:test";
import { testPrisma } from "./test-database";
import { resolveSsoUser } from "../../src/modules/auth/sso.service";

describe("SSO account linking rules", () => {
  const suffix = crypto.randomUUID();
  const createdUserIds: string[] = [];

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await testPrisma.externalIdentity.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await testPrisma.refreshToken.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await testPrisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await testPrisma.$disconnect();
  });

  test("creates a passenger for a new verified identity", async () => {
    const subject = `sub-new-${suffix}`;
    const email = `sso-new-${suffix}@example.test`;

    const user = await resolveSsoUser(
      { sub: subject, email, emailVerified: true, name: "SSO New" },
      "oidc",
      testPrisma,
    );
    createdUserIds.push(user.id);

    expect(user.role).toBe("PASSENGER");
    expect(user.email).toBe(email);
    expect(user.passwordHash).toBeNull();

    const identity = await testPrisma.externalIdentity.findUnique({
      where: {
        provider_providerSubject: {
          provider: "oidc",
          providerSubject: subject,
        },
      },
    });
    expect(identity?.userId).toBe(user.id);
  });

  test("never auto-links to an existing local account by email", async () => {
    const email = `sso-existing-${suffix}@example.test`;
    const local = await testPrisma.user.create({
      data: { email, name: "Local User", passwordHash: "hash" },
    });
    createdUserIds.push(local.id);

    await expect(
      resolveSsoUser(
        { sub: `sub-existing-${suffix}`, email, emailVerified: true },
        "oidc",
        testPrisma,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });

    const identities = await testPrisma.externalIdentity.count({
      where: { userId: local.id },
    });
    expect(identities).toBe(0);
  });

  test("signs in an already-linked identity", async () => {
    const subject = `sub-linked-${suffix}`;
    const user = await testPrisma.user.create({
      data: { email: `sso-linked-${suffix}@example.test`, name: "Linked" },
    });
    createdUserIds.push(user.id);

    await testPrisma.externalIdentity.create({
      data: { userId: user.id, provider: "oidc", providerSubject: subject },
    });

    const resolved = await resolveSsoUser(
      { sub: subject, email: "ignored@example.test", emailVerified: false },
      "oidc",
      testPrisma,
    );

    expect(resolved.id).toBe(user.id);
  });

  test("rejects unverified provider email for new accounts", async () => {
    await expect(
      resolveSsoUser(
        {
          sub: `sub-unverified-${suffix}`,
          email: `sso-unverified-${suffix}@example.test`,
          emailVerified: false,
        },
        "oidc",
        testPrisma,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  test("rejects a missing provider email for new accounts", async () => {
    await expect(
      resolveSsoUser(
        { sub: `sub-noemail-${suffix}`, emailVerified: true },
        "oidc",
        testPrisma,
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  test("rejects inactive linked accounts", async () => {
    const subject = `sub-inactive-${suffix}`;
    const user = await testPrisma.user.create({
      data: {
        email: `sso-inactive-${suffix}@example.test`,
        isActive: false,
      },
    });
    createdUserIds.push(user.id);

    await testPrisma.externalIdentity.create({
      data: { userId: user.id, provider: "oidc", providerSubject: subject },
    });

    await expect(
      resolveSsoUser(
        { sub: subject, emailVerified: true },
        "oidc",
        testPrisma,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
