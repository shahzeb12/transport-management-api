import { Request, Response, NextFunction } from "express";
import { getAuditLogsQuerySchema } from "./audit.validation";
import { getAuditLogs } from "./audit.service";
import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { successResponse } from "../../utils/api-response";

export async function getAuditLogsController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Audit Logs']
    #swagger.summary = 'List audit log entries'
    #swagger.description = 'Returns paginated audit log entries. Company admins see entries scoped to their company; super admins see all entries.'
    #swagger.security = [{ "bearerAuth": [] }]
    #swagger.parameters['page'] = { in: 'query', type: 'integer', description: 'Page number (default: 1)' }
    #swagger.parameters['limit'] = { in: 'query', type: 'integer', description: 'Records per page (1–100, default: 20)' }
    #swagger.parameters['method'] = {
      in: 'query',
      type: 'string',
      enum: ['POST', 'PUT', 'PATCH', 'DELETE'],
      description: 'Filter by HTTP method'
    }
    #swagger.parameters['statusCode'] = { in: 'query', type: 'integer', description: 'Filter by exact response status code' }
    #swagger.parameters['statusClass'] = {
      in: 'query',
      type: 'string',
      enum: ['2xx', '4xx', '5xx'],
      description: 'Filter by response status class'
    }
    #swagger.parameters['entityType'] = { in: 'query', type: 'string', description: 'Filter by entity type (e.g. bookings, vehicles)' }
    #swagger.parameters['search'] = { in: 'query', type: 'string', description: 'Search path, action, or entity id' }
    #swagger.responses[200] = { description: 'Audit logs retrieved successfully' }
    #swagger.responses[403] = { description: 'Forbidden' }
  */
  try {
    const query = getAuditLogsQuerySchema.parse(req.query);
    const authenticatedReq = req as AuthenticatedRequest;

    if (!authenticatedReq.user) {
      throw new Error("Authenticated user context is missing");
    }

    const result = await getAuditLogs(query, {
      companyId: authenticatedReq.user.companyId,
      role: authenticatedReq.user.role,
    });

    return successResponse(res, {
      message: "Audit logs retrieved successfully",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}
