import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/role.middleware";
import { createVehicleController, getVehiclesController } from 
"./vehicle.controller";

const router = Router();

router.get(
  "/",
  authenticate,
  authorize("COMPANY_ADMIN", "DISPATCHER"),
  getVehiclesController
);

router.post(
  "/",
  authenticate,
  authorize("COMPANY_ADMIN", "DISPATCHER"),
  createVehicleController
);

export default router;
