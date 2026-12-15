import { Router } from "express";
import { getUsersController } from "./user.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/role.middleware";

const router = Router();

router.get(
  "/",
  authenticate,
  authorize("SUPER_ADMIN", "COMPANY_ADMIN"),
  getUsersController
);

export default router;