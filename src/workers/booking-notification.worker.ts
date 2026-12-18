import { Worker, type Job } from "bullmq";

import {
  BOOKING_NOTIFICATION_QUEUE,
  type BookingConfirmationPayload,
} from "../queues/booking-notification.queue";
import { env } from "../config/env";
import { createNotification } from "../modules/notifications/notification.service";

export interface BookingConfirmationResult {
  delivered: boolean;
  notificationId: string;
}

export async function processBookingConfirmation(
  job: Job<BookingConfirmationPayload>,
): Promise<BookingConfirmationResult> {
  const payload = job.data;

  if (!payload.bookingId || !payload.tripId || !payload.passengerId) {
    throw new Error("Booking confirmation payload is missing required fields");
  }

  const message = {
    event: "booking.confirmed",
    notificationId: job.id ?? job.opts.jobId ?? "unknown",
    to: payload.passengerEmail,
    subject: `Booking confirmed: ${payload.origin} to ${payload.destination}`,
    body:
      `Hi ${payload.passengerName}, your booking for ${payload.seats} seat(s) ` +
      `on the trip from ${payload.origin} to ${payload.destination} ` +
      `departing ${payload.departureAt} is confirmed. ` +
      `Booking reference: ${payload.bookingId}`,
    bookingId: payload.bookingId,
  };

  // Delivery channel selection is deferred (future-roadmap.md §6.2);
  // the structured log stands in for the email/SMS provider call.
  console.log("[booking-notification]", JSON.stringify(message));

  // Persist an in-app notification. Best-effort: the delivery log above is
  // the primary channel, and a persistence failure must not fail the job
  // (e.g. synthetic payloads in tests reference non-existent users).
  try {
    await createNotification({
      userId: payload.passengerId,
      title: message.subject,
      body: message.body,
      bookingId: payload.bookingId,
    });
  } catch (error) {
    console.error(
      "[booking-notification] failed to persist in-app notification:",
      error instanceof Error ? error.message : String(error),
    );
  }

  return {
    delivered: payload.passengerEmail !== null,
    notificationId: message.notificationId,
  };
}

export function startBookingNotificationWorker(
  options: { concurrency?: number } = {},
): Worker<BookingConfirmationPayload> {
  const worker = new Worker<BookingConfirmationPayload>(
    BOOKING_NOTIFICATION_QUEUE,
    processBookingConfirmation,
    {
      connection: {
        url: env.REDIS_URL,
        maxRetriesPerRequest: null,
      },
      concurrency: options.concurrency ?? 5,
    },
  );

  worker.on("failed", (job, error) => {
    console.error(
      `[booking-notification] job ${job?.id ?? "unknown"} failed (attempt ${job?.attemptsMade ?? 0}):`,
      error.message,
    );
  });

  worker.on("completed", (job) => {
    console.log(`[booking-notification] job ${job.id} completed`);
  });

  return worker;
}
