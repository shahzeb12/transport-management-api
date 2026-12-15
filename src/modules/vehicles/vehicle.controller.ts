import { Request, Response, NextFunction } from "express";
import { getVehiclesQuerySchema, createVehicleSchema } from 
"./vehicle.validation";
import { getVehicles, createVehicle } from "./vehicle.service";
import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { successResponse } from "../../utils/api-response";

export async function createVehicleController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const input = createVehicleSchema.parse(req.body);
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user context is missing");
    }

    const vehicle = await createVehicle(input, {
      companyId: authenticatedReq.user.companyId,
    });

    return successResponse(
      res,
      {
        message: "Vehicle created successfully",
        data: vehicle,
      },
      201
    );
  } catch (error) {
    return next(error);
  }
}

export async function getVehiclesController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const query = getVehiclesQuerySchema.parse(req.query);
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user context is missing");
    }

    const result = await getVehicles(query, {
      companyId: authenticatedReq.user.companyId,
    });

    return successResponse(res, {
      message: "Vehicles retrieved successfully",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}
