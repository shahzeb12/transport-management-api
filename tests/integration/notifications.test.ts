import { afterAll, describe, expect, test } from "bun:test";
import { testPrisma } from "./test-database";
import {
  createNotification,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "../../src/modules/notifications/notification.service";

describe("Notifications", () => {
  const suffix = crypto.randomUUID();
  const userIds: string[] = [];

  async function createUser(label: string) {
    const user = await testPrisma.user.create({
      data: { name: label, email: `${label}-${suffix}@example.test` },
    });
    userIds.push(user.id);
    return user;
  }

  afterAll(async () => {
    if (userIds.length > 0) {
      await testPrisma.notification.deleteMany({
        where: { userId: { in: userIds } },
      });
      await testPrisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await testPrisma.$disconnect();
  });

  test("lists only own notifications with unread count", async () => {
    const alice = await createUser("alice");
    const bob = await createUser("bob");

    await createNotification(
      { userId: alice.id, title: "A1", body: "one" },
      testPrisma,
    );
    await createNotification(
      { userId: alice.id, title: "A2", body: "two" },
      testPrisma,
    );
    await createNotification(
      { userId: bob.id, title: "B1", body: "three" },
      testPrisma,
    );

    const result = await getNotifications(
      alice.id,
      { page: 1, limit: 10 },
      testPrisma,
    );

    expect(result.notifications).toHaveLength(2);
    expect(result.notifications.every((n) => n.userId === alice.id)).toBe(true);
    expect(result.unreadCount).toBe(2);
    expect(result.pagination.total).toBe(2);
  });

  test("marks a single notification as read", async () => {
    const user = await createUser("reader");
    const notification = await createNotification(
      { userId: user.id, title: "Read me", body: "body" },
      testPrisma,
    );

    const updated = await markNotificationRead(
      user.id,
      notification.id,
      testPrisma,
    );

    expect(updated.readAt).not.toBeNull();

    const after = await getNotifications(
      user.id,
      { page: 1, limit: 10 },
      testPrisma,
    );
    expect(after.unreadCount).toBe(0);
  });

  test("cannot mark another user's notification as read", async () => {
    const owner = await createUser("owner");
    const intruder = await createUser("intruder");
    const notification = await createNotification(
      { userId: owner.id, title: "Private", body: "body" },
      testPrisma,
    );

    await expect(
      markNotificationRead(intruder.id, notification.id, testPrisma),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  test("marks all notifications as read", async () => {
    const user = await createUser("bulk");
    await createNotification(
      { userId: user.id, title: "N1", body: "b" },
      testPrisma,
    );
    await createNotification(
      { userId: user.id, title: "N2", body: "b" },
      testPrisma,
    );

    const result = await markAllNotificationsRead(user.id, testPrisma);
    expect(result.updated).toBeGreaterThanOrEqual(2);

    const after = await getNotifications(
      user.id,
      { page: 1, limit: 10 },
      testPrisma,
    );
    expect(after.unreadCount).toBe(0);
  });

  test("filters unread only", async () => {
    const user = await createUser("filter");
    const first = await createNotification(
      { userId: user.id, title: "U1", body: "b" },
      testPrisma,
    );
    await createNotification(
      { userId: user.id, title: "U2", body: "b" },
      testPrisma,
    );
    await markNotificationRead(user.id, first.id, testPrisma);

    const unread = await getNotifications(
      user.id,
      { page: 1, limit: 10, unreadOnly: true },
      testPrisma,
    );

    expect(unread.notifications).toHaveLength(1);
    expect(unread.notifications[0]!.title).toBe("U2");
  });
});
