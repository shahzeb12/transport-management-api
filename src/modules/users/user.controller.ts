
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { ApiError } from "../../utils/api-error";
import { getUsersQuerySchema, anonymizeMeSchema, exportMeSchema } from "./user.validation";
import { getUsers, anonymizeUser, exportUser } from "./user.service";
import { successResponse } from "../../utils/api-response";
import { prisma } from "../../config/database";

type DatabaseClient = typeof prisma;

export async function getUsersController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Users']
    #swagger.summary = 'List users'
    #swagger.description = 'Returns a paginated list of users belonging to the authenticated user’s company.'

    #swagger.parameters['page'] = {
      in: 'query',
      description: 'Page number (default: 1)',
      required: false,
      type: 'integer',
      example: 1
    }

    #swagger.parameters['limit'] = {
      in: 'query',
      description: 'Number of users per page (default: 10, maximum: 100)',
      required: false,
      type: 'integer',
      example: 10
    }

    #swagger.parameters['search'] = {
      in: 'query',
      description: 'Optional search term',
      required: false,
      type: 'string',
      example: 'Shahzeb'
    }
    
#swagger.responses[400] = {
  description: 'Validation failed',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Validation failed' },
          errors: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                field: { type: 'string', example: 'page' },
                message: { type: 'string', example: 'Invalid input' }
              }
            }
          },
          data: { type: 'null', example: null }
        }
      }
    }
  }
}

#swagger.responses[401] = {
  description: 'Authentication required or access token is invalid or expired',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Authentication required' },
          data: { type: 'null', example: null }
        }
      }
    }
  }
}

#swagger.responses[403] = {
  description: 'Authenticated user does not have permission to list users',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Unauthorized' },
          data: { type: 'null', example: null }
        }
      }
    }
  }
}

#swagger.responses[500] = {
  description: 'Internal server error',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Internal server error' },
          data: { type: 'null', example: null }
        }
      }
    }
  }
}

    #swagger.responses[200] = {
      description: 'Users retrieved successfully',
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              success: {
                type: 'boolean',
                example: true
              },
              message: {
                type: 'string',
                example: 'Users retrieved successfully'
              },
              data: {
                type: 'object',
                properties: {
                  users: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: {
                          type: 'string',
                          example: 'uuid'
                        },
                        name: {
                          type: 'string',
                          example: 'John Doe'
                        },
                        email: {
                          type: 'string',
                          example: 'john@example.com'
                        },
                        role: {
                          type: 'string',
                          example: 'COMPANY_ADMIN'
                        },
                        isActive: {
                          type: 'boolean',
                          example: true
                        },
                        companyId: {
                          type: 'string',
                          nullable: true,
                          example: 'uuid'
                        },
                        createdAt: {
                          type: 'string',
                          format: 'date-time',
                          example: '2026-01-01T10:00:00.000Z'
                        }
                      }
                    }
                  },
                  pagination: {
                    type: 'object',
                    properties: {
                      page: {
                        type: 'number',
                        example: 1
                      },
                      limit: {
                        type: 'number',
                        example: 10
                      },
                      total: {
                        type: 'number',
                        example: 25
                      },
                      totalPages: {
                        type: 'number',
                        example: 3
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  */
  try {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }

    const query = getUsersQuerySchema.parse(req.query);
    const result = await getUsers(query, req.user);

    return successResponse(res, {
      message: "Users retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export function createAnonymizeMeController(db: DatabaseClient = prisma) {
  return async function anonymizeMeController(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) {
  /*
    #swagger.tags = ['Users']
    #swagger.summary = 'Anonymize my account (GDPR right to erasure)'
    #swagger.description = 'Permanently strips personal data for the authenticated user: name, email, and password hash are removed, refresh tokens are revoked, linked driver license data is cleared, and the account is deactivated. Bookings and trips are retained for operational integrity without personal identifiers.'
    #swagger.security = [{ bearerAuth: [] }]

    #swagger.responses[200] = {
      description: 'Account anonymized successfully',
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string', example: 'Account anonymized successfully' },
              data: {
                type: 'object',
                properties: {
                  id: { type: 'string', format: 'uuid', example: 'uuid' },
                  anonymizedAt: { type: 'string', format: 'date-time', example: '2026-12-18T10:00:00.000Z' },
                  isActive: { type: 'boolean', example: false }
                }
              }
            }
          }
        }
      }
    }

    #swagger.responses[400] = {
      description: 'Validation failed (unexpected request body)'
    }

    #swagger.responses[401] = {
      description: 'Authentication required or account is inactive'
    }

    #swagger.responses[409] = {
      description: 'Account has already been anonymized'
    }

    #swagger.responses[500] = {
      description: 'Internal server error'
    }
  */
    try {
      if (!req.user) {
        throw new ApiError(401, "Authentication required");
      }

      anonymizeMeSchema.parse(req.body ?? {});

      const result = await anonymizeUser(req.user.userId, db);

      return successResponse(res, {
        message: "Account anonymized successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}

export const anonymizeMeController = createAnonymizeMeController();

export function createExportMeController(db: DatabaseClient = prisma) {
  return async function exportMeController(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) {
  /*
    #swagger.tags = ['Users']
    #swagger.summary = 'Export my personal data (GDPR right to portability)'
    #swagger.description = 'Returns all personal data associated with the authenticated user: profile, bookings with trip and vehicle details, and any linked driver record including trip history. Password hashes and token data are never included.'
    #swagger.security = [{ bearerAuth: [] }]

    #swagger.responses[200] = {
      description: 'Personal data exported successfully',
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              success: { type: 'boolean', example: true },
              message: { type: 'string', example: 'Personal data exported successfully' },
              data: {
                type: 'object',
                properties: {
                  user: {
                    type: 'object',
                    properties: {
                      id: { type: 'string', format: 'uuid', example: 'uuid' },
                      name: { type: 'string', nullable: true, example: 'John Doe' },
                      email: { type: 'string', format: 'email', nullable: true, example: 'john@example.com' },
                      role: { type: 'string', example: 'PASSENGER' },
                      companyId: { type: 'string', format: 'uuid', nullable: true, example: 'uuid' },
                      isActive: { type: 'boolean', example: true },
                      anonymizedAt: { type: 'string', format: 'date-time', nullable: true, example: null },
                      createdAt: { type: 'string', format: 'date-time', example: '2026-12-18T10:00:00.000Z' },
                      updatedAt: { type: 'string', format: 'date-time', example: '2026-12-18T10:00:00.000Z' }
                    }
                  },
                  bookings: { type: 'array', items: { type: 'object' } },
                  driver: { type: 'object', nullable: true, example: null }
                }
              }
            }
          }
        }
      }
    }

    #swagger.responses[400] = {
      description: 'Validation failed (unexpected request body)'
    }

    #swagger.responses[401] = {
      description: 'Authentication required or account is inactive'
    }

    #swagger.responses[404] = {
      description: 'User not found'
    }

    #swagger.responses[500] = {
      description: 'Internal server error'
    }
  */
    try {
      if (!req.user) {
        throw new ApiError(401, "Authentication required");
      }

      exportMeSchema.parse(req.body ?? {});

      const result = await exportUser(req.user.userId, db);

      return successResponse(res, {
        message: "Personal data exported successfully",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}

export const exportMeController = createExportMeController();
