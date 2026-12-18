
import type { RequestHandler } from "express";
import { rateLimit, MemoryStore } from "express-rate-limit";
import type { Store } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";

import { redis } from "../config/redis";

type RateLimiterConfig = {
  windowMs: number;
  limit: number;
  message: string;
  store: Store;
};

type RedisRateLimiterConfig = Omit<RateLimiterConfig, "store"> & {
  prefix: string;
};

export function createRateLimiter({
  windowMs,
  limit,
  message,
  store,
}: RateLimiterConfig): RequestHandler {
  return rateLimit({
    store,
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message,
      data: null,
    },
  });
}

function createRedisRateLimiter({
  windowMs,
  limit,
  prefix,
  message,
}: RedisRateLimiterConfig): RequestHandler {
  let limiter: RequestHandler | undefined;

  return (req, res, next) => {
    if (!limiter) {
      limiter = createRateLimiter({
        windowMs,
        limit,
        message,
        store: new RedisStore({
          sendCommand: (...args: string[]) => redis.sendCommand(args),
          prefix,
        }),
      });
    }

    return limiter(req, res, next);
  };
}

export const loginRateLimiter = createRedisRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  prefix: "rate-limit:login:",
  message: "Too many login attempts. Please try again in 15 minutes.",
});

export const registerRateLimiter = createRedisRateLimiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  prefix: "rate-limit:register:",
  message: "Too many registration attempts. Please try again in 1 hour.",
});

export const refreshRateLimiter = createRedisRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  prefix: "rate-limit:refresh:",
  message: "Too many refresh attempts. Please try again in 15 minutes.",
});

export { MemoryStore };
