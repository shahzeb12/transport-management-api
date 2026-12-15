
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/role.middleware";
import {
  createDriverController,
  getDriversController,
  getDriverByIdController,
  updateDriverController
} from "./driver.controller";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  authorize("COMPANY_ADMIN", "DISPATCHER"),
  getDriversController
);

router.get(
  "/:id",
  authorize("COMPANY_ADMIN", "DISPATCHER"),
  getDriverByIdController
);

router.post(
  "/",
  authorize("COMPANY_ADMIN"),
  createDriverController
);

router.patch(
  "/:id",
  authorize("COMPANY_ADMIN"),
  updateDriverController
);

export default router;

