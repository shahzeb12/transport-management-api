import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/role.middleware";
import {
  createVehicleController,
  getVehiclesController,
  updateVehicleController,
  getVehicleByIdController,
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

export default router;