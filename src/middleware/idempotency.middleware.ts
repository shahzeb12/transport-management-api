import type { Request, Response, NextFunction, RequestHandler } from "express";
import { z } from "zod";

import { ApiError } from "../utils/api-error";
import { redis } from "../config/redis";

const IN_PROGRESS = "in-progress";
const DEFAULT_TTL_SECONDS = 24 * 60 * 60;

const idempotencyKeySchema = z.string().uuid("Idempotency-Key must be a valid UUID");

export interface IdempotencyStore {
  setIfNotExists(key: string, value: string, ttlSeconds: number): Promise<boolean>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  delete(key: string): Promise<void>;
}

export function createRedisIdempotencyStore(): IdempotencyStore {
  return {
    async setIfNotExists(key, value, ttlSeconds) {
      const result = await redis.set(key, value, {
        NX: true,
        EX: ttlSeconds,
      });
      return result === "OK";
    },
    async get(key) {
      return redis.get(key);
    },
    async set(key, value, ttlSeconds) {
      await redis.set(key, value, { EX: ttlSeconds });
    },
    async delete(key) {
      await redis.del(key);
    },
  };
}

export function createMemoryIdempotencyStore(): IdempotencyStore {
  const entries = new Map<string, { value: string; expiresAt: number }>();

  function read(key: string): string | null {
    const entry = entries.get(key);
    if (!entry) {
      return null;
    }
    if (entry.expiresAt <= Date.now()) {
      entries.delete(key);
      return null;
    }
    return entry.value;
  }

  return {
    async setIfNotExists(key, value, ttlSeconds) {
      if (read(key) !== null) {
        return false;
      }
      entries.set(key, {
        value,
        expiresAt: Date.now() + ttlSeconds * 1000,
      });
      return true;
    },
    async get(key) {
      return read(key);
    },
    async set(key, value, ttlSeconds) {
      entries.set(key, {
        value,
        expiresAt: Date.now() + ttlSeconds * 1000,
      });
    },
    async delete(key) {
      entries.delete(key);
    },
  };
}

interface IdempotencyOptions {
  store?: IdempotencyStore;
  ttlSeconds?: number;
}

export function createIdempotencyMiddleware(
  options: IdempotencyOptions = {},
): RequestHandler {
  const store = options.store ?? createRedisIdempotencyStore();
  const ttlSeconds = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;

  return async function idempotency(req: Request, res: Response, next: NextFunction) {
    try {
      const rawKey = req.header("Idempotency-Key");

      if (!rawKey) {
        return next();
      }

      const parsedKey = idempotencyKeySchema.safeParse(rawKey);
      if (!parsedKey.success) {
        return next(new ApiError(400, "Idempotency-Key must be a valid UUID"));
      }

      const authenticatedReq = req as Request & {
        user?: { userId: string; role: string; companyId: string | null };
      };

      if (!authenticatedReq.user) {
        return next(new ApiError(401, "Authentication required"));
      }

      const storeKey = [
        "idempotency",
        authenticatedReq.user.userId,
        req.method,
        `${req.baseUrl}${req.path}`,
        parsedKey.data,
      ].join(":");

      const acquired = await store.setIfNotExists(
        storeKey,
        IN_PROGRESS,
        ttlSeconds,
      );

      if (!acquired) {
        const existing = await store.get(storeKey);

        if (existing === IN_PROGRESS) {
          return next(
            new ApiError(
              409,
              "A request with this Idempotency-Key is already in progress",
            ),
          );
        }

        const stored = JSON.parse(existing ?? "{}") as {
          status?: number;
          body?: unknown;
        };

        res.setHeader("Idempotency-Replayed", "true");
        return res.status(stored.status ?? 200).json(stored.body ?? {});
      }

      let storedResponse: { status: number; body: unknown } | undefined;

      const originalJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          storedResponse = { status: res.statusCode, body };
          void store
            .set(storeKey, JSON.stringify(storedResponse), ttlSeconds)
            .catch((error) => {
              console.error("Failed to store idempotent response:", error);
            });
        } else {
          void store.delete(storeKey).catch((error) => {
            console.error("Failed to release idempotency lock:", error);
          });
        }
        return originalJson(body);
      }) as Response["json"];

      res.on("finish", () => {
        if (!storedResponse) {
          // Response failed or ended without a storable body; release the
          // lock so the client can retry with the same key.
          void store.delete(storeKey).catch(() => {});
        }
      });

      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export const idempotency = createIdempotencyMiddleware();
