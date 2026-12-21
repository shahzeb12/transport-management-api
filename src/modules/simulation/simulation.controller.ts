import type { NextFunction, Request, Response } from "express";

import type { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { enqueueSimulationStep } from "../../queues/vehicle-simulation.queue";
import { ApiError } from "../../utils/api-error";
import { successResponse } from "../../utils/api-response";
import {
  getSimulation,
  startSimulation,
  stopSimulation,
  updateSimulationSpeed,
} from "./simulation.service";
import {
  startSimulationSchema,
  updateSimulationSpeedSchema,
} from "./simulation.validation";

function requireCompany(req: Request): { userId: string; companyId: string } {
  const authenticatedReq = req as AuthenticatedRequest;

  if (!authenticatedReq.user) {
    throw new ApiError(401, "Authentication required");
  }

  if (!authenticatedReq.user.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  return {
    userId: authenticatedReq.user.userId,
    companyId: authenticatedReq.user.companyId,
  };
}

export async function startSimulationController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { companyId } = requireCompany(req);
    const { speedKmh } = startSimulationSchema.parse(req.body ?? {});

    const state = await startSimulation(
      req.params.id as string,
      companyId,
      speedKmh
    );

    await enqueueSimulationStep(
      {
        vehicleId: state.vehicleId,
        companyId: state.companyId,
        tripId: state.tripId,
        runId: state.runId,
      },
      0
    );

    return successResponse(
      res,
      {
        message: "Vehicle simulation started",
        data: state,
      },
      201
    );
  } catch (error) {
    return next(error);
  }
}

export async function getSimulationController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { companyId } = requireCompany(req);
    const state = await getSimulation(req.params.id as string, companyId);

    return successResponse(res, {
      message: state ? "Simulation state retrieved" : "No active simulation",
      data: state,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateSimulationController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { companyId } = requireCompany(req);
    const { speedKmh } = updateSimulationSpeedSchema.parse(req.body);

    const state = await updateSimulationSpeed(
      req.params.id as string,
      companyId,
      speedKmh
    );

    return successResponse(res, {
      message: "Simulation speed updated",
      data: state,
    });
  } catch (error) {
    return next(error);
  }
}

export async function stopSimulationController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const { companyId } = requireCompany(req);
    await stopSimulation(req.params.id as string, companyId);

    return successResponse(res, {
      message: "Vehicle simulation stopped",
      data: { active: false },
    });
  } catch (error) {
    return next(error);
  }
}
