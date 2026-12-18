import { prisma } from "../config/database";
import { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../utils/jwt";
import { ApiError } from "../utils/api-error";
type DatabaseClient = typeof prisma;

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    role: string;
    companyId: string | null;
  };
}

export function createAuthenticate(db: DatabaseClient = prisma) {
  return async function authenticate(
    req: AuthenticatedRequest,
    _res: Response,
    next: NextFunction
  ) {
  const authHeader = req.headers.authorization;

if (!authHeader) {
  return next(new ApiError(401, "Authentication required"));
}

const [scheme, token, ...extraParts] = authHeader.trim().split(/\s+/);

if (
  scheme?.toLowerCase() !== "bearer" ||
  !token ||
  extraParts.length > 0
) {
  return next(new ApiError(401, "Invalid authorization header"));
}

  let tokenPayload;

  try {
    tokenPayload = verifyAccessToken(token);
  } catch {
    return next(new ApiError(401, "Invalid or expired access token"));
  }

  try {
    const currentUser = await db.user.findUnique({
      where: { id: tokenPayload.userId },
      select: {
        id: true,
        role: true,
        companyId: true,
        isActive: true,
      },
    });

    if (!currentUser || !currentUser.isActive) {
      return next(new ApiError(401, "User account is inactive or unavailable"));
    }

    req.user = {
      userId: currentUser.id,
      role: currentUser.role,
      companyId: currentUser.companyId,
    };

    return next();
  } catch (error) {
    return next(error);
  }
}
}

export const authenticate = createAuthenticate();
