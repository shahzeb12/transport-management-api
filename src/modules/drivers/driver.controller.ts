
import type { Response, NextFunction } from "express";
import type { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { createDriver, getDriverById, getDrivers, updateDriver } from "./driver.service";
import {
  createDriverSchema,
  getDriversQuerySchema,
  updateDriverSchema
} from "./driver.validation";

export async function getDriversController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const query = getDriversQuerySchema.parse(req.query);

    const result = await getDrivers(query, {
      companyId: req.user!.companyId,
    });

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function createDriverController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const input = createDriverSchema.parse(req.body);

    const driver = await createDriver(input, {
      companyId: req.user!.companyId,
    });

    res.status(201).json({
      message: "Driver created successfully",
      driver,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateDriverController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const input = updateDriverSchema.parse(req.body);

    const driver = await updateDriver(
      req.params.id as string,
      input,
      { companyId: req.user!.companyId }
    );

    res.status(200).json({
      message: "Driver updated successfully",
      driver,
    });
  } catch (error) {
    next(error);
  }
}

export async function getDriverByIdController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const driver = await getDriverById(
      req.params.id as string,
      { companyId: req.user!.companyId }
    );

    res.status(200).json({ driver });
  } catch (error) {
    next(error);
  }
}

