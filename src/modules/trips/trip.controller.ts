import { Request, Response, NextFunction } from "express";

import {
  createTripSchema,
  getTripsQuerySchema,
  updateTripSchema,
} from "./trip.validation";

import {
  createTrip,
  getTrips,
  getTripById,
  updateTrip,
} from "./trip.service";

import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { successResponse } from "../../utils/api-response";
import { z } from "zod";

export async function createTripController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  /* 
    #swagger.tags = ['Trips']
    #swagger.summary = 'Create a trip'
    #swagger.description = 'Creates a trip with an assigned driver and vehicle.'
    #swagger.security = [{ "bearerAuth": [] }]
    #swagger.responses[201] = { description: 'Trip created successfully' }
  */
  try {
    const input = createTripSchema.parse(req.body);
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user not found");
    }

    const trip = await createTrip(input, {
      companyId: authenticatedReq.user.companyId,
    });

    return successResponse(
      res,
      { message: "Trip created successfully", data: { trip } },
      201
    );
  } catch (error) {
    return next(error);
  }
}

export async function getTripsController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Trips']
    #swagger.summary = 'Get all trips'
    #swagger.description = 'Returns paginated trips for the authenticated company.'
    #swagger.security = [{ "bearerAuth": [] }]
    #swagger.parameters['page'] = { in: 'query', type: 'integer' }
    #swagger.parameters['limit'] = { in: 'query', type: 'integer' }
    #swagger.parameters['search'] = { in: 'query', type: 'string' }
    #swagger.parameters['status'] = { in: 'query', type: 'string' }
    #swagger.parameters['driverId'] = { in: 'query', type: 'string' }
    #swagger.parameters['vehicleId'] = { in: 'query', type: 'string' }
    #swagger.responses[200] = { description: 'Trips retrieved successfully' }
  */
  try {
    const query = getTripsQuerySchema.parse(req.query);
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user not found");
    }

    const result = await getTrips(query, {
      companyId: authenticatedReq.user.companyId,
    });

    return successResponse(res, {
      message: "Trips retrieved successfully",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getTripByIdController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Trips']
    #swagger.summary = 'Get trip by ID'
    #swagger.description = 'Returns a trip with its assigned driver, vehicle, and bookings.'
    #swagger.security = [{ "bearerAuth": [] }]
    #swagger.parameters['id'] = { in: 'path', required: true, type: 'string' }
    #swagger.responses[200] = { description: 'Trip retrieved successfully' }
    #swagger.responses[404] = { description: 'Trip not found' }
  */
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user not found");
    }

    const trip = await getTripById(id, {
      companyId: authenticatedReq.user.companyId,
    });

    return successResponse(res, {
      message: "Trip retrieved successfully",
      data: { trip },
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateTripController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Trips']
    #swagger.summary = 'Update a trip'
    #swagger.description = 'Updates trip details, schedule, or status.'
    #swagger.security = [{ "bearerAuth": [] }]
    #swagger.parameters['id'] = { in: 'path', required: true, type: 'string' }
    #swagger.responses[200] = { description: 'Trip updated successfully' }
    #swagger.responses[404] = { description: 'Trip not found' }
    #swagger.responses[409] = { description: 'Schedule conflict' }
  */
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const input = updateTripSchema.parse(req.body);
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user not found");
    }

    const trip = await updateTrip(id, input, {
      companyId: authenticatedReq.user.companyId,
    });

    return successResponse(res, {
      message: "Trip updated successfully",
      data: { trip },
    });
  } catch (error) {
    return next(error);
  }
}