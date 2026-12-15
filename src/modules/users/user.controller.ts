import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { ApiError } from "../../utils/api-error";
import { getUsersQuerySchema } from "./user.validation";
import { getUsers } from "./user.service";
import { successResponse } from "../../utils/api-response";

export async function getUsersController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
	if (!req.user) {
  	  throw new ApiError(401, "Authentication required");
	}
    const query = getUsersQuerySchema.parse(req.query);

    const result = await getUsers(query, req.user);

    return successResponse(
      res,
      {
        message: "Users retrieved successfully",
        data: result,
      }
    );
  } catch (error) {
    next(error);
  }
}
