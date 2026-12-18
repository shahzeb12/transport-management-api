import { Router } from "express";

import {
  createTripController,
  getTripsController,
  getTripByIdController,
  updateTripController,
} from "./trip.controller";

import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/role.middleware";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  authorize("COMPANY_ADMIN", "DISPATCHER", "PASSENGER"),
  getTripsController
);

router.get(
  "/:id",
  authorize("COMPANY_ADMIN", "DISPATCHER"),
  getTripByIdController
);

router.post(
  "/",
  authorize("COMPANY_ADMIN", "DISPATCHER"),
  createTripController
);

router.patch(
  "/:id",
  authorize("COMPANY_ADMIN", "DISPATCHER"),
  updateTripController
);

export default router;