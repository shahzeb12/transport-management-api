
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
