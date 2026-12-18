import { Queue } from "bullmq";
import IORedis from "ioredis";

import { env } from "../config/env";

export const BOOKING_NOTIFICATION_QUEUE = "booking-notifications";
export const BOOKING_CONFIRMATION_JOB = "booking-confirmation";

export interface BookingConfirmationPayload {
  bookingId: string;
  passengerId: string;
  passengerName: string;
  passengerEmail: string | null;
  tripId: string;
  origin: string;
  destination: string;
  departureAt: string;
  seats: number;
}

let connection: IORedis | undefined;
let queue: Queue<BookingConfirmationPayload> | undefined;

function getQueueConnection(): IORedis {
  if (!connection) {
    connection = new IORedis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableOfflineQueue: false,
      connectTimeout: 5_000,
    });

    connection.on("error", (error) => {
      console.error("Booking notification queue Redis error:", error.message);
    });
  }

  return connection;
}

export function getBookingNotificationQueue(): Queue<BookingConfirmationPayload> {
  if (!queue) {
    queue = new Queue<BookingConfirmationPayload>(BOOKING_NOTIFICATION_QUEUE, {
      connection: getQueueConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 1_000,
        },
        removeOnComplete: { count: 100 },
        removeOnFail: { count: 500 },
      },
    });
  }

  return queue;
}

export async function enqueueBookingConfirmation(
  payload: BookingConfirmationPayload,
): Promise<void> {
  await getBookingNotificationQueue().add(BOOKING_CONFIRMATION_JOB, payload, {
    jobId: `${BOOKING_CONFIRMATION_JOB}-${payload.bookingId}`,
  });
}

export async function closeBookingNotificationQueue(): Promise<void> {
  if (queue) {
    await queue.close();
    queue = undefined;
  }

  if (connection) {
    await connection.quit();
    connection = undefined;
  }
}
