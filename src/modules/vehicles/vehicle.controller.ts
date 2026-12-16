import { Request, Response, NextFunction } from "express";
import {
  getVehiclesQuerySchema,
  createVehicleSchema,
  updateVehicleSchema,
} from "./vehicle.validation";
import {
  getVehicles,
  createVehicle,
  updateVehicle,
  getVehicleById,
} from "./vehicle.service";
import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { successResponse } from "../../utils/api-response";

export async function createVehicleController(
  req: Request,
  res: Response,
  next: NextFunction
) {

/*
  #swagger.tags = ['Vehicles']
  #swagger.summary = 'Create a vehicle'
  #swagger.description = 'Creates a vehicle under the authenticated user’s company.'
  #swagger.requestBody = {
    required: true,
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["registrationNo", "capacity"],
          properties: {
            registrationNo: { type: "string", minLength: 1, maxLength: 50, example: "ABC-123" },
            make: { type: "string", maxLength: 100, example: "Toyota" },
            model: { type: "string", maxLength: 100, example: "Coaster" },
            year: { type: "integer", minimum: 1900, example: 2024 },
            capacity: { type: "integer", minimum: 1, example: 30 }
          }
        }
      }
    }
  }
  #swagger.responses[201] = {
    description: 'Vehicle created successfully'
  }
*/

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

/*
  #swagger.tags = ['Vehicles']
  #swagger.summary = 'List company vehicles'
  #swagger.description = 'Returns paginated vehicles belonging to the authenticated user’s company.'
  #swagger.parameters['page'] = {
    in: 'query',
    type: 'integer',
    description: 'Page number (default: 1)'
  }
  #swagger.parameters['limit'] = {
    in: 'query',
    type: 'integer',
    description: 'Number of records per page (1–100, default: 10)'
  }
  #swagger.parameters['search'] = {
    in: 'query',
    type: 'string',
    description: 'Search vehicles'
  }
  #swagger.parameters['isActive'] = {
    in: 'query',
    type: 'boolean',
    description: 'Filter by active status'
  }
  #swagger.responses[200] = {
    description: 'Vehicles retrieved successfully'
  }
*/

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

export async function updateVehicleController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Vehicles']
    #swagger.summary = 'Update a vehicle'
    #swagger.description = 'Updates a vehicle belonging to the authenticated user’s company.'
    #swagger.parameters['id'] = {
      in: 'path',
      required: true,
      type: 'string',
      format: 'uuid'
    }
    #swagger.responses[200] = {
      description: 'Vehicle updated successfully'
    }
  */

  try {
    const input = updateVehicleSchema.parse(req.body);
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user context is missing");
    }

    const vehicle = await updateVehicle(
      req.params.id as string,
      input,
      {
        companyId: authenticatedReq.user.companyId,
      }
    );

    return successResponse(res, {
      message: "Vehicle updated successfully",
      data: vehicle,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getVehicleByIdController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Vehicles']
    #swagger.summary = 'Get vehicle details'
    #swagger.description = 'Returns a vehicle and its recent trips for the authenticated company.'
    #swagger.parameters['id'] = {
      in: 'path',
      required: true,
      type: 'string',
      format: 'uuid'
    }
    #swagger.responses[200] = {
      description: 'Vehicle retrieved successfully'
    }
  */

  try {
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user context is missing");
    }

    const vehicle = await getVehicleById(
      req.params.id as string,
      {
        companyId: authenticatedReq.user.companyId,
      }
    );

    return successResponse(res, {
      message: "Vehicle retrieved successfully",
      data: vehicle,
    });
  } catch (error) {
    return next(error);
  }
}
