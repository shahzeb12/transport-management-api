
import { Request, Response, NextFunction } from "express";

import {
  createBookingSchema,
  listBookingsSchema,
  bookingIdSchema,
} from "./booking.validation";

import {
  createBooking,
  getBookings,
  cancelBooking,
} from "./booking.service";

import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { successResponse } from "../../utils/api-response";

export async function createBookingController(
  req: Request,
  res: Response,
  next: NextFunction
) {
/*
  #swagger.tags = ['Bookings']
  #swagger.summary = 'Create a trip booking'
  #swagger.description = 'Creates a booking for the authenticated passenger on a scheduled trip. Supports safe retries: send an Idempotency-Key header (UUID) and duplicate requests will replay the original response instead of creating another booking.'
  #swagger.parameters['Idempotency-Key'] = {
    in: 'header',
    required: false,
    type: 'string',
    format: 'uuid',
    description: 'Optional UUID that makes retries safe. Replays of a completed request return the original response with the Idempotency-Replayed header set to true.'
  }
  #swagger.requestBody = {
    required: true,
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["tripId"],
          properties: {
            tripId: {
              type: "string",
              format: "uuid",
              example: "550e8400-e29b-41d4-a716-446655440000"
            },
            seats: {
  type: "integer",
  minimum: 1,
  maximum: 10,
  default: 1,
  example: 2
}
          }
        }
      }
    }
  }
  #swagger.responses[201] = {
    description: 'Booking created successfully'
  }
  #swagger.responses[409] = {
    description: 'Duplicate active booking, insufficient seats, or an earlier request with the same Idempotency-Key is still in progress'
  }
*/
  try {
    const input = createBookingSchema.parse(req.body);
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user context is missing");
    }

    const booking = await createBooking(
      authenticatedReq.user.userId,
      authenticatedReq.user.companyId,
      input
    );

    return successResponse(
      res,
      {
        message: "Booking created successfully",
        data: booking,
      },
      201
    );
  } catch (error) {
    return next(error);
  }
}

export async function getBookingsController(
  req: Request,
  res: Response,
  next: NextFunction
) {
/*
  #swagger.tags = ['Bookings']
  #swagger.summary = 'List bookings'
  #swagger.description = 'Returns bookings accessible to the authenticated user, with pagination and optional status filtering.'
  #swagger.parameters['page'] = {
    in: 'query',
    type: 'integer',
    description: 'Page number (minimum: 1, default: 1)'
  }
  #swagger.parameters['limit'] = {
    in: 'query',
    type: 'integer',
    description: 'Records per page (1–100, default: 10)'
  }
  #swagger.parameters['status'] = {
    in: 'query',
    type: 'string',
    enum: ['PENDING', 'CONFIRMED', 'CANCELLED'],
    description: 'Filter bookings by status'
  }
  #swagger.responses[200] = {
    description: 'Bookings retrieved successfully'
  }
*/
  try {
    const query = listBookingsSchema.parse(req.query);
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user context is missing");
    }

    const result = await getBookings(
      authenticatedReq.user.userId,
      authenticatedReq.user.companyId,
      authenticatedReq.user.role,
      query
    );

    return successResponse(res, {
      message: "Bookings retrieved successfully",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

export async function cancelBookingController(
  req: Request,
  res: Response,
  next: NextFunction
) {
/*
  #swagger.tags = ['Bookings']
  #swagger.summary = 'Cancel a booking'
  #swagger.description = 'Cancels an active booking accessible to the authenticated user.'
  #swagger.parameters['id'] = {
    in: 'path',
    required: true,
    type: 'string',
    format: 'uuid',
    description: 'Booking ID'
  }
  #swagger.responses[200] = {
    description: 'Booking cancelled successfully'
  }
*/
  try {
    const { id } = bookingIdSchema.parse(req.params);
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user context is missing");
    }

    const booking = await cancelBooking(
      id,
      authenticatedReq.user.userId,
      authenticatedReq.user.companyId,
      authenticatedReq.user.role
    );

    return successResponse(res, {
      message: "Booking cancelled successfully",
      data: booking,
    });
  } catch (error) {
    return next(error);
  }
}

