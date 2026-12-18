import { describe, expect, test, beforeEach } from "bun:test";
import express from "express";
import request from "supertest";
import { randomUUID } from "node:crypto";

import {
  createIdempotencyMiddleware,
  createMemoryIdempotencyStore,
  type IdempotencyStore,
} from "../src/middleware/idempotency.middleware";
import { ApiError } from "../src/utils/api-error";
import { errorMiddleware } from "../src/middleware/error.middleware";

function createApp(
  store: IdempotencyStore,
  handler: (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => void,
) {
  const app = express();

  app.use(express.json());

  app.use((req, _res, next) => {
    const userId = (req.header("X-Test-User") as string | undefined) ?? "user-1";
    (req as express.Request & { user?: unknown }).user = {
      userId,
      role: "PASSENGER",
      companyId: "company-1",
    };
    next();
  });

  app.post(
    "/things",
    createIdempotencyMiddleware({ store }),
    handler,
  );

  app.use(errorMiddleware);

  return app;
}

describe("Idempotency middleware", () => {
  let store: IdempotencyStore;
  let handlerCalls: number;

  beforeEach(() => {
    store = createMemoryIdempotencyStore();
    handlerCalls = 0;
  });

  const successHandler = (
    _req: express.Request,
    res: express.Response,
  ) => {
    handlerCalls += 1;
    res.status(201).json({
      success: true,
      message: "Created",
      data: { id: "thing-1", call: handlerCalls },
    });
  };

  test("passes through when no Idempotency-Key header is sent", async () => {
    const app = createApp(store, successHandler);

    const response = await request(app).post("/things").send({});

    expect(response.status).toBe(201);
    expect(response.headers["idempotency-replayed"]).toBeUndefined();
    expect(handlerCalls).toBe(1);
  });

  test("rejects an invalid Idempotency-Key", async () => {
    const app = createApp(store, successHandler);

    const response = await request(app)
      .post("/things")
      .set("Idempotency-Key", "not-a-uuid")
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Idempotency-Key must be a valid UUID");
    expect(handlerCalls).toBe(0);
  });

  test("stores the first successful response", async () => {
    const app = createApp(store, successHandler);
    const key = randomUUID();

    const response = await request(app)
      .post("/things")
      .set("Idempotency-Key", key)
      .send({});

    expect(response.status).toBe(201);
    expect(response.headers["idempotency-replayed"]).toBeUndefined();
    expect(handlerCalls).toBe(1);
  });

  test("replays the stored response for a duplicate request", async () => {
    const app = createApp(store, successHandler);
    const key = randomUUID();

    const first = await request(app)
      .post("/things")
      .set("Idempotency-Key", key)
      .send({});

    const second = await request(app)
      .post("/things")
      .set("Idempotency-Key", key)
      .send({});

    expect(second.status).toBe(201);
    expect(second.headers["idempotency-replayed"]).toBe("true");
    expect(second.body).toEqual(first.body);
    expect(handlerCalls).toBe(1);
  });

  test("returns 409 while an identical request is still in progress", async () => {
    const app = createApp(store, successHandler);
    const key = randomUUID();

    const storeKey = `idempotency:user-1:POST:/things:${key}`;
    await store.setIfNotExists(storeKey, "in-progress", 60);

    const response = await request(app)
      .post("/things")
      .set("Idempotency-Key", key)
      .send({});

    expect(response.status).toBe(409);
    expect(response.body.message).toBe(
      "A request with this Idempotency-Key is already in progress",
    );
    expect(handlerCalls).toBe(0);
  });

  test("releases the lock after a failed request so retries can succeed", async () => {
    let shouldFail = true;

    const app = createApp(store, (req, res, next) => {
      handlerCalls += 1;
      if (shouldFail) {
        return next(new ApiError(409, "Not enough seats available"));
      }
      return res.status(201).json({
        success: true,
        message: "Created",
        data: { id: "thing-1" },
      });
    });

    const key = randomUUID();

    const failed = await request(app)
      .post("/things")
      .set("Idempotency-Key", key)
      .send({});

    expect(failed.status).toBe(409);
    expect(handlerCalls).toBe(1);

    shouldFail = false;

    const retried = await request(app)
      .post("/things")
      .set("Idempotency-Key", key)
      .send({});

    expect(retried.status).toBe(201);
    expect(retried.headers["idempotency-replayed"]).toBeUndefined();
    expect(handlerCalls).toBe(2);
  });

  test("scopes keys per user", async () => {
    const app = createApp(store, successHandler);
    const key = randomUUID();

    const userA = await request(app)
      .post("/things")
      .set("Idempotency-Key", key)
      .set("X-Test-User", "user-a")
      .send({});

    const userB = await request(app)
      .post("/things")
      .set("Idempotency-Key", key)
      .set("X-Test-User", "user-b")
      .send({});

    expect(userA.status).toBe(201);
    expect(userB.status).toBe(201);
    expect(userB.headers["idempotency-replayed"]).toBeUndefined();
    expect(handlerCalls).toBe(2);
  });
});
