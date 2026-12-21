import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/role.middleware";
import {
  getFleetController,
  getMyRideController,
  streamFleetController,
} from "./tracking.controller";

const router = Router();

router.use(authenticate);

router.get(
  "/fleet",
  authorize("COMPANY_ADMIN", "DISPATCHER"),
  getFleetController
);

router.get(
  "/stream",
  authorize("COMPANY_ADMIN", "DISPATCHER"),
  streamFleetController
);

router.get("/me", getMyRideController);

export default router;
