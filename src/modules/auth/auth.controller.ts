import { Request, Response, NextFunction } from "express";
import { successResponse } from "../../utils/api-response";
import { registerSchema, loginSchema } from "./auth.validation";
import { registerUser, loginUser } from "./auth.service";

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction
) {
/* 
  #swagger.tags = ['Authentication']
  #swagger.summary = 'Log in a user'
  #swagger.description = 'Authenticates a user using email and password.'
  #swagger.requestBody = {
    required: true,
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["email", "password"],
          properties: {
            email: { type: "string", format: "email", example: "user@example.com" },
            password: { type: "string", minLength: 1, example: "password123" }
          }
        }
      }
    }
  }

  #swagger.responses[200] = {
  description: 'Login successful',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'Login successful' },
          data: {
            type: 'object',
            properties: {
              accessToken: {
                type: 'string',
                description: 'JWT access token'
              },
              user: {
                type: 'object',
                properties: {
                  id: { type: 'string', format: 'uuid', example: 'uuid' },
                  name: { type: 'string', example: 'John Doe' },
                  email: { type: 'string', format: 'email', example: 'john@example.com' },
                  role: {
                    type: 'string',
                    enum: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'DISPATCHER', 'DRIVER', 'PASSENGER'],
                    example: 'PASSENGER'
                  },
                  companyId: {
                    type: 'string',
                    format: 'uuid',
                    nullable: true,
                    example: null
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
                  field: { type: 'string', example: 'email' },
                  message: { type: 'string', example: 'Invalid email' }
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
  description: 'Invalid email or password, or inactive account',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Invalid email or password' },
          data: { type: 'object', nullable: true, example: null }
        }
      }
    }
  }
}

#swagger.responses[429] = {
  description: 'Too many login attempts. Maximum 5 attempts per 15 minutes.',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: {
            type: 'string',
            example: 'Too many login attempts. Please try again in 15 minutes.'
          },
          data: { type: 'object', nullable: true, example: null }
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

  #swagger.security = []
*/
  try {
    const input = loginSchema.parse(req.body);

    const result = await loginUser(input);

    return successResponse(res, {
      message: "Login successful",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function registerController(
  req: Request,
  res: Response,
  next: NextFunction
) {
/*
  #swagger.tags = ['Authentication']
  #swagger.summary = 'Register a passenger'
  #swagger.description = 'Creates a new passenger account.'
  #swagger.requestBody = {
    required: true,
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["name", "email", "password"],
          properties: {
            name: { type: "string", minLength: 2, maxLength: 100, example: "John Doe" },
            email: { type: "string", format: "email", example: "john@example.com" },
            password: { type: "string", minLength: 8, maxLength: 72, example: "password123" }
          }
        }
      }
    }
  }
  
#swagger.responses[201] = {
  description: 'Passenger account created successfully',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string', example: 'Registration successful' },
          data: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid', example: 'uuid' },
              name: { type: 'string', example: 'John Doe' },
              email: { type: 'string', format: 'email', example: 'john@example.com' },
              role: {
                type: 'string',
                enum: ['PASSENGER'],
                example: 'PASSENGER'
              },
              createdAt: {
                type: 'string',
                format: 'date-time',
                example: '2026-12-16T10:00:00.000Z'
              }
            }
          }
        }
      }
    }
  }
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
                field: { type: 'string', example: 'email' },
                message: {
                  type: 'string',
                  example: 'Invalid email'
                }
              }
            }
          },
          data: {
  type: 'null',
  example: null
}
        }
      }
    }
  }
}
#swagger.responses[409] = {
  description: 'Email is already registered',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: {
            type: 'string',
            example: 'Email is already registered'
          },
          data: {
            type: 'null',
            example: null
          }
        }
      }
    }
  }
}
#swagger.responses[429] = {
  description: 'Registration rate limit exceeded. Maximum 5 attempts per hour.',
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: {
            type: 'string',
            example: 'Too many registration attempts. Please try again in 1 hour.'
          },
          data: {
            type: 'null',
            example: null
          }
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
          message: {
            type: 'string',
            example: 'Internal server error'
          },
          data: {
            type: 'null',
            example: null
          }
        }
      }
    }
  }
}
  #swagger.security = []
*/
  try {
    const input = registerSchema.parse(req.body);

    const user = await registerUser(input);

    return successResponse(
      res,
      {
        message: "Registration successful",
        data: user,
      },
      201
    );
  } catch (error) {
    next(error);
  }
}
