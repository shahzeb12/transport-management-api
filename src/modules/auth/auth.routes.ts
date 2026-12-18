
import { Router } from "express";

import {
  registerController,
  loginController,
  refreshTokenController,
  logoutController,
  getCurrentUserController
} from "./auth.controller";

import {
  loginRateLimiter,
  registerRateLimiter,
  refreshRateLimiter,
} from "../../middleware/rate-limit.middleware";

import { authenticate } from "../../middleware/auth.middleware";

const router = Router();

router.post("/register", registerRateLimiter, registerController);
router.post("/login", loginRateLimiter, loginController);
router.get("/me", authenticate, getCurrentUserController);
router.post("/refresh", refreshRateLimiter, refreshTokenController);
router.post("/logout", logoutController);

export default router;
