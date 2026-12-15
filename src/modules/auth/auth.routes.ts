import { Router } from "express";
import {
  registerController,
  loginController,
} from "./auth.controller";
import { loginRateLimiter , registerRateLimiter } from "../../middleware/rate-limit.middleware";

const router = Router();

router.post("/register", registerRateLimiter, registerController);
router.post("/login", loginRateLimiter, loginController);


export default router;
