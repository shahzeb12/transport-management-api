import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import type { Job, Worker } from "bullmq";

import {
  enqueueBookingConfirmation,
  getBookingNotificationQueue,
  closeBookingNotificationQueue,
  type BookingConfirmationPayload,
} from "../../src/queues/booking-notification.queue";
import {
  startBookingNotificationWorker,
  processBookingConfirmation,
} from "../../src/workers/booking-notification.worker";

async function waitForJobState(
  job: Job,
  target: "completed" | "failed",
  timeoutMs = 8_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const state = await job.getState();
    if (state === target) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  throw new Error(`Job did not reach state "${target}" within ${timeoutMs}ms`);
}

describe("Booking notification queue", () => {
  let worker: Worker<BookingConfirmationPayload>;
  const createdJobIds: string[] = [];

  function buildPayload(): BookingConfirmationPayload {
    const suffix = randomUUID();
    return {
      bookingId: `booking-${suffix}`,
      passengerId: `passenger-${suffix}`,
      passengerName: "Queue Test Passenger",
      passengerEmail: `queue-test-${suffix}@example.test`,
      tripId: `trip-${suffix}`,
      origin: "Karachi",
      destination: "Hyderabad",
      departureAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      seats: 2,
    };
  }

  beforeAll(() => {
    worker = startBookingNotificationWorker({ concurrency: 1 });
  });

  afterAll(async () => {
    await worker.close();

    const queue = getBookingNotificationQueue();
    for (const jobId of createdJobIds) {
      const job = await queue.getJob(jobId);
      if (job) {
        await job.remove().catch(() => {});
      }
    }

    await closeBookingNotificationQueue();
  });

  test("enqueue stores the job with a deterministic job id and retry policy", async () => {
    const payload = buildPayload();
    const jobId = `booking-confirmation-${payload.bookingId}`;

    await enqueueBookingConfirmation(payload);
    createdJobIds.push(jobId);

    const job = await getBookingNotificationQueue().getJob(jobId);

    expect(job).toBeDefined();
    expect(job!.name).toBe("booking-confirmation");
    expect(job!.data).toEqual(payload);
    expect(job!.opts.attempts).toBe(3);
    expect(job!.opts.backoff).toEqual({ type: "exponential", delay: 1000 });
  });

  test("duplicate enqueues collapse into a single job", async () => {
    const payload = buildPayload();
    const jobId = `booking-confirmation-${payload.bookingId}`;

    await enqueueBookingConfirmation(payload);
    await enqueueBookingConfirmation(payload);
    createdJobIds.push(jobId);

    const jobs = await getBookingNotificationQueue().getJobs([
      "waiting",
      "active",
      "completed",
      "delayed",
      "failed",
    ]);

    const matching = jobs.filter(
      (job) => job.data.bookingId === payload.bookingId,
    );
    expect(matching).toHaveLength(1);
  });

  test(
    "worker processes a booking confirmation and reports delivery",
    async () => {
      const payload = buildPayload();
      const jobId = `booking-confirmation-${payload.bookingId}`;

      await enqueueBookingConfirmation(payload);
      createdJobIds.push(jobId);

      const job = await getBookingNotificationQueue().getJob(jobId);
      expect(job).toBeDefined();

      await waitForJobState(job!, "completed");

      const completed = await getBookingNotificationQueue().getJob(jobId);
      expect(completed!.returnvalue).toEqual({
        delivered: true,
        notificationId: expect.any(String),
      });
    },
    15_000,
  );

  test(
    "worker fails fast on malformed payloads",
    async () => {
      const jobId = `booking-confirmation-malformed-${randomUUID()}`;

      const job = await getBookingNotificationQueue().add(
        "booking-confirmation",
        { bookingId: "" } as unknown as BookingConfirmationPayload,
        { jobId, attempts: 1 },
      );
      createdJobIds.push(jobId);

      await waitForJobState(job, "failed");

      const failed = await getBookingNotificationQueue().getJob(jobId);
      expect(failed!.failedReason).toContain("missing required fields");
      expect(failed!.attemptsMade).toBe(1);
    },
    15_000,
  );

  test("processBookingConfirmation builds the notification message", async () => {
    const payload = buildPayload();

    const result = await processBookingConfirmation({
      data: payload,
      id: "job-1",
      opts: { jobId: "job-1" },
    } as never);

    expect(result).toEqual({
      delivered: true,
      notificationId: expect.any(String),
    });
  });
});
