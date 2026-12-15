
import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/role.middleware";

import {
  createBookingController,
  getBookingsController,
  cancelBookingController,
} from "./booking.controller";

const router = Router();

router.use(authenticate);

router.post(
  "/",
  authorize("PASSENGER"),
  createBookingController
);

router.get(
  "/",
  authorize("PASSENGER", "COMPANY_ADMIN", "DISPATCHER"),
  getBookingsController
);

router.patch(
  "/:id/cancel",
  authorize("PASSENGER", "COMPANY_ADMIN", "DISPATCHER"),
  cancelBookingController
);

export default router;
