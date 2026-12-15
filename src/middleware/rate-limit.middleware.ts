import { RedisStore } from "rate-limit-redis";
import { redis } from "../config/redis";
import {rateLimit} from "express-rate-limit";

const loginStore = new RedisStore({
  sendCommand: (...args: string[]) => redis.sendCommand(args),
  prefix: "rate-limit:login:",
});

const registerStore = new RedisStore({
  sendCommand: (...args: string[]) => redis.sendCommand(args),
  prefix: "rate-limit:register:",
});

export const loginRateLimiter = rateLimit({
  store: loginStore,
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts. Please try again in 15 minutes.",
    data: null,
  },
});

export const registerRateLimiter = rateLimit({
  store: registerStore,
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many registration attempts. Please try again in 1 hour.",
    data: null,
  },
});