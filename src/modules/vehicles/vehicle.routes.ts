import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/role.middleware";
import {
  createVehicleController,
  getVehiclesController,
  updateVehicleController,
  getVehicleByIdController,
  updateVehicleLocationController,
} from "./vehicle.controller";

const router = Router();

router.get("/", authenticate, authorize("COMPANY_ADMIN", "DISPATCHER"), getVehiclesController);
router.get(
  "/:id",
  authenticate,
  authorize("COMPANY_ADMIN", "DISPATCHER"),
  getVehicleByIdController
);
router.post("/", authenticate, authorize("COMPANY_ADMIN", "DISPATCHER"), createVehicleController);
router.patch(
  "/:id",
  authenticate,
  authorize("COMPANY_ADMIN", "DISPATCHER"),
  updateVehicleController
);
router.patch(
  "/:id/location",
  authenticate,
  authorize("COMPANY_ADMIN", "DISPATCHER", "DRIVER"),
  updateVehicleLocationController
);

export default router;