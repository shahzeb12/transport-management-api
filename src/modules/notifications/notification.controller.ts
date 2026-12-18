import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { ApiError } from "../../utils/api-error";
import { successResponse } from "../../utils/api-response";
import { getNotificationsQuerySchema } from "./notification.validation";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "./notification.service";

export async function getNotificationsController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Notifications']
    #swagger.summary = 'List my notifications'
    #swagger.description = 'Returns paginated notifications for the authenticated user, newest first, with an unread count.'
    #swagger.security = [{ "bearerAuth": [] }]
    #swagger.parameters['page'] = { in: 'query', type: 'integer', description: 'Page number (default: 1)' }
    #swagger.parameters['limit'] = { in: 'query', type: 'integer', description: 'Records per page (1–100, default: 20)' }
    #swagger.parameters['unreadOnly'] = { in: 'query', type: 'boolean', description: 'Only return unread notifications' }
    #swagger.responses[200] = { description: 'Notifications retrieved successfully' }
    #swagger.responses[401] = { description: 'Authentication required' }
  */
  try {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }

    const query = getNotificationsQuerySchema.parse(req.query);
    const result = await getNotifications(req.user.userId, query);

    return successResponse(res, {
      message: "Notifications retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function markNotificationReadController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Notifications']
    #swagger.summary = 'Mark a notification as read'
    #swagger.security = [{ "bearerAuth": [] }]
    #swagger.responses[200] = { description: 'Notification marked as read' }
    #swagger.responses[404] = { description: 'Notification not found' }
  */
  try {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }

    const id = req.params.id;
    if (typeof id !== "string" || !id) {
      throw new ApiError(400, "Notification id is required");
    }

    const notification = await markNotificationRead(req.user.userId, id);

    return successResponse(res, {
      message: "Notification marked as read",
      data: notification,
    });
  } catch (error) {
    next(error);
  }
}

export async function markAllNotificationsReadController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Notifications']
    #swagger.summary = 'Mark all my notifications as read'
    #swagger.security = [{ "bearerAuth": [] }]
    #swagger.responses[200] = { description: 'All notifications marked as read' }
  */
  try {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }

    const result = await markAllNotificationsRead(req.user.userId);

    return successResponse(res, {
      message: "All notifications marked as read",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
