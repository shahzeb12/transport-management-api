import { prisma } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import { AuthenticatedRequest } from "../../middleware/auth.middleware";
import { Request, Response, NextFunction } from "express";
import { successResponse } from "../../utils/api-response";
import {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  logoutSchema,
  updateProfileSchema,
  changePasswordSchema,
  ssoCallbackSchema,
} from "./auth.validation";

import {
  registerUser,
  loginUser,
  updateProfile,
  changePassword,
} from "./auth.service";

import {
  getOidcSettings,
  getDiscovery,
  completeSsoCallback,
} from "./sso.service";

import {
  rotateRefreshToken,
  revokeRefreshToken,
} from "./refresh-token.service";

type DatabaseClient = typeof prisma;

export function createLoginController(
  service = loginUser
) {
  return async function loginController(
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

    const result = await service(input);

    return successResponse(res, {
      message: "Login successful",
      data: result,
    });
  } catch (error) {
    next(error);
  }
  };
}

export const loginController = createLoginController();



export function createRegisterController(
  service = registerUser
) {
  return async function registerController(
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

    const user = await service(input);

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
  };
}

export const registerController = createRegisterController();





export function createRefreshTokenController(
  service = rotateRefreshToken
) {
  return async function refreshTokenController(
  req: Request,
  res: Response,
  next: NextFunction
) {
/*
  #swagger.tags = ['Authentication']
  #swagger.summary = 'Refresh access token'
  #swagger.description = 'Rotates a refresh token and returns a new access token and refresh token. The previous refresh token is invalidated.'

  #swagger.requestBody = {
    required: true,
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["refreshToken"],
          properties: {
            refreshToken: {
              type: "string",
              example: "your-refresh-token"
            }
          }
        }
      }
    }
  }

  #swagger.responses[200] = {
    description: 'Tokens refreshed successfully',
    content: {
      'application/json': {
        schema: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: {
              type: 'string',
              example: 'Token refreshed successfully'
            },
            data: {
              type: 'object',
              properties: {
                accessToken: { type: 'string' },
                refreshToken: { type: 'string' }
              }
            }
          }
        }
      }
    }
  }

  #swagger.responses[400] = {
    description: 'Invalid request body'
  }

  #swagger.responses[401] = {
    description: 'Invalid, expired, revoked, or reused refresh token'
  }

  #swagger.responses[500] = {
    description: 'Internal server error'
  }

  #swagger.security = []
*/
  try {
    const input = refreshTokenSchema.parse(req.body);
    const result = await service(input.refreshToken);

    return successResponse(res, {
      message: "Token refreshed successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
  };
}

export const refreshTokenController = createRefreshTokenController();




export function createLogoutController(
  service = revokeRefreshToken
) {
  return async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction
) {
/*
  #swagger.tags = ['Authentication']
  #swagger.summary = 'Log out a user'
  #swagger.description = 'Revokes the supplied refresh token. Other active sessions remain valid.'

  #swagger.requestBody = {
    required: true,
    content: {
      "application/json": {
        schema: {
          type: "object",
          required: ["refreshToken"],
          properties: {
            refreshToken: {
              type: "string",
              example: "your-refresh-token"
            }
          }
        }
      }
    }
  }

  #swagger.responses[200] = {
    description: 'Logout successful',
    content: {
      'application/json': {
        schema: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string', example: 'Logout successful' },
            data: { type: 'null', example: null }
          }
        }
      }
    }
  }

  #swagger.responses[400] = {
    description: 'Invalid request body'
  }

  #swagger.responses[500] = {
    description: 'Internal server error'
  }

  #swagger.security = []
*/
  try {
    const input = logoutSchema.parse(req.body);

    await service(input.refreshToken);

    return successResponse(res, {
      message: "Logout successful",
    });
  } catch (error) {
    next(error);
  }
  };
}

export const logoutController = createLogoutController();



export function createGetCurrentUserController(
  db: DatabaseClient = prisma
) {
  return async function getCurrentUserController(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) {
  /*
    #swagger.tags = ['Authentication']
    #swagger.summary = 'Get current authenticated user'
    #swagger.description = 'Returns the profile of the currently authenticated user.'
    #swagger.security = [{ bearerAuth: [] }]
    #swagger.responses[200] = {
      description: 'Current user retrieved successfully'
    }
    #swagger.responses[401] = {
      description: 'Authentication required or invalid token'
    }
    #swagger.responses[404] = {
      description: 'User not found'
    }
  */

  try {
    const user = await db.user.findUnique({
      where: { id: req.user!.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        companyId: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new ApiError(404, "User not found");
    }

    return successResponse(res, {
      message: "Current user retrieved successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
}
}

export const getCurrentUserController = createGetCurrentUserController();

export async function updateProfileController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Authentication']
    #swagger.summary = 'Update my profile'
    #swagger.description = 'Updates the display name of the authenticated user.'
    #swagger.security = [{ bearerAuth: [] }]
    #swagger.requestBody = {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["name"],
            properties: {
              name: { type: "string", minLength: 2, maxLength: 100, example: "John Doe" }
            }
          }
        }
      }
    }
    #swagger.responses[200] = { description: 'Profile updated successfully' }
    #swagger.responses[400] = { description: 'Validation failed' }
    #swagger.responses[401] = { description: 'Authentication required' }
  */
  try {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }

    const input = updateProfileSchema.parse(req.body);
    const user = await updateProfile(req.user.userId, input);

    return successResponse(res, {
      message: "Profile updated successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
}

export async function changePasswordController(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Authentication']
    #swagger.summary = 'Change my password'
    #swagger.description = 'Changes the password of the authenticated user. All refresh tokens are revoked; other sessions must re-authenticate.'
    #swagger.security = [{ bearerAuth: [] }]
    #swagger.requestBody = {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["currentPassword", "newPassword"],
            properties: {
              currentPassword: { type: "string", example: "OldPassword123!" },
              newPassword: { type: "string", minLength: 8, maxLength: 72, example: "NewPassword123!" }
            }
          }
        }
      }
    }
    #swagger.responses[200] = { description: 'Password changed successfully' }
    #swagger.responses[400] = { description: 'Validation failed or password change unavailable' }
    #swagger.responses[401] = { description: 'Authentication required or current password incorrect' }
  */
  try {
    if (!req.user) {
      throw new ApiError(401, "Authentication required");
    }

    const input = changePasswordSchema.parse(req.body);
    await changePassword(req.user.userId, input);

    return successResponse(res, {
      message: "Password changed successfully. Please sign in again.",
      data: null,
    });
  } catch (error) {
    next(error);
  }
}


export async function getSsoConfigController(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Authentication']
    #swagger.summary = 'Get SSO configuration'
    #swagger.description = 'Returns the OIDC settings the frontend needs to start the Authorization Code + PKCE flow. enabled is false when SSO is not configured.'
    #swagger.responses[200] = { description: 'SSO configuration retrieved' }
  */
  try {
    const settings = getOidcSettings();

    if (!settings) {
      return successResponse(res, {
        message: "SSO is not configured",
        data: { enabled: false },
      });
    }

    let discovery;
    try {
      discovery = await getDiscovery(settings);
    } catch {
      return successResponse(res, {
        message: "Identity provider is unavailable",
        data: { enabled: false },
      });
    }

    return successResponse(res, {
      message: "SSO configuration retrieved",
      data: {
        enabled: true,
        issuer: settings.issuer,
        clientId: settings.clientId,
        redirectUri: settings.redirectUri,
        scopes: settings.scopes,
        authorizationEndpoint: discovery.authorization_endpoint,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function ssoCallbackController(
  req: Request,
  res: Response,
  next: NextFunction
) {
  /*
    #swagger.tags = ['Authentication']
    #swagger.summary = 'Complete SSO sign-in'
    #swagger.description = 'Exchanges an OIDC authorization code (with PKCE verifier) for the application access token and refresh token. The external tokens never leave the backend.'
    #swagger.requestBody = {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["code", "codeVerifier", "nonce", "redirectUri"],
            properties: {
              code: { type: "string" },
              codeVerifier: { type: "string" },
              nonce: { type: "string" },
              redirectUri: { type: "string", format: "uri" }
            }
          }
        }
      }
    }
    #swagger.responses[200] = { description: 'SSO sign-in successful' }
    #swagger.responses[401] = { description: 'Code exchange or id_token validation failed' }
    #swagger.responses[409] = { description: 'Local account with the same email exists and must be linked explicitly' }
  */
  try {
    const input = ssoCallbackSchema.parse(req.body);
    const result = await completeSsoCallback(input);

    return successResponse(res, {
      message: "SSO sign-in successful",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
