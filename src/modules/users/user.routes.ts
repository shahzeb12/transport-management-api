import { Router } from "express";
import {
  getUsersController,
  anonymizeMeController,
  exportMeController,
} from "./user.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/role.middleware";

const router = Router();

router.get(
  "/",
  authenticate,
  authorize("SUPER_ADMIN", "COMPANY_ADMIN"),
  getUsersController
);

router.delete("/me", authenticate, anonymizeMeController);

router.get("/me/export", authenticate, exportMeController);

export default router;