import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "./auth.middleware";
import { ApiError } from "../utils/api-error";

export function authorize(...allowedRoles: string[]) {
  return (
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ) => {
    if (!req.user) {
      return next(new ApiError(401, "Authentication required"));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, "You do not have permission to perform this action"));
    }

    next();
  };
}
