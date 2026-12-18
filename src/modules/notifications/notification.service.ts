import { prisma } from "../../config/database";
import type { PrismaClient } from "../../../generated/prisma/client";
import { ApiError } from "../../utils/api-error";
import type { GetNotificationsQuery } from "./notification.validation";

export interface CreateNotificationInput {
  userId: string;
  type?: string;
  title: string;
  body: string;
  bookingId?: string | null;
}

export async function createNotification(
  input: CreateNotificationInput,
  db: PrismaClient = prisma,
) {
  return db.notification.create({
    data: {
      userId: input.userId,
      type: input.type ?? "BOOKING_CONFIRMED",
      title: input.title,
      body: input.body,
      bookingId: input.bookingId ?? null,
    },
  });
}

export async function getNotifications(
  userId: string,
  query: GetNotificationsQuery,
  db: PrismaClient = prisma,
) {
  const { page, limit, unreadOnly } = query;

  const where = {
    userId,
    ...(unreadOnly ? { readAt: null } : {}),
  };

  const [notifications, total, unreadCount] = await Promise.all([
    db.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    db.notification.count({ where }),
    db.notification.count({ where: { userId, readAt: null } }),
  ]);

  return {
    notifications,
    unreadCount,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
  db: PrismaClient = prisma,
) {
  const notification = await db.notification.findFirst({
    where: { id: notificationId, userId },
  });

  if (!notification) {
    throw new ApiError(404, "Notification not found");
  }

  return db.notification.update({
    where: { id: notificationId },
    data: { readAt: notification.readAt ?? new Date() },
  });
}

export async function markAllNotificationsRead(
  userId: string,
  db: PrismaClient = prisma,
) {
  const result = await db.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });

  return { updated: result.count };
}
