
import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/role.middleware";
import { idempotency } from "../../middleware/idempotency.middleware";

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
  idempotency,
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
