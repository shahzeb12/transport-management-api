import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { authorize } from "../../middleware/role.middleware";
import { getAuditLogsController } from "./audit.controller";

const router = Router();

router.get(
  "/",
  authenticate,
  authorize("SUPER_ADMIN", "COMPANY_ADMIN"),
  getAuditLogsController
);

export default router;
