
import { describe, expect, test } from "bun:test";
import express from "express";
import request from "supertest";

import {
  createRateLimiter,
  MemoryStore,
} from "../src/middleware/rate-limit.middleware";

function createTestApp(limit: number) {
  const app = express();

  const limiter = createRateLimiter({
    windowMs: 60 * 1000,
    limit,
    prefix: "test:",
    message: "Too many requests. Please try again later.",
    store: new MemoryStore(),
  });

  app.get("/test", limiter, (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Request successful",
    });
  });

  return app;
}

describe("Rate limit middleware", () => {
  test("allows requests within the configured limit", async () => {
    const app = createTestApp(3);

    const first = await request(app).get("/test");
    const second = await request(app).get("/test");
    const third = await request(app).get("/test");

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(200);
  });

  test("returns 429 when the configured limit is exceeded", async () => {
    const app = createTestApp(2);

    await request(app).get("/test");
    await request(app).get("/test");

    const response = await request(app).get("/test");

    expect(response.status).toBe(429);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe(
      "Too many requests. Please try again later.",
    );
    expect(response.body.data).toBeNull();
  });

  test("keeps counters independent between limiter instances", async () => {
    const firstApp = createTestApp(1);
    const secondApp = createTestApp(1);

    const firstResponse = await request(firstApp).get("/test");
    const secondResponse = await request(secondApp).get("/test");

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(200);
  });
});

