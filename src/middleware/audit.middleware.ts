import type { Request, Response, NextFunction, RequestHandler } from "express";

import { prisma } from "../config/database";

type DatabaseClient = typeof prisma;

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const UUID_PATTERN =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

interface AuditContext {
  userId?: string;
  role?: string;
  companyId?: string | null;
}

// Routing context (baseUrl, params) is restored by Express once an error
// propagates out of a router, so entity data is derived from originalUrl
// instead — identical results for success and error responses.
function resolveEntityType(path: string): string | null {
  const segments = path.split("?")[0]!.split("/").filter(Boolean);
  const apiIndex = segments.indexOf("api");
  const start = apiIndex >= 0 ? apiIndex + 2 : 0;

  return segments[start] ?? null;
}

function resolveEntityId(path: string): string | null {
  return path.match(UUID_PATTERN)?.[0] ?? null;
}

export function createAuditMiddleware(db: DatabaseClient = prisma): RequestHandler {
  return function audit(req: Request, res: Response, next: NextFunction) {
    if (!MUTATING_METHODS.has(req.method)) {
      return next();
    }

    res.on("finish", () => {
      const context = (req as Request & { user?: AuditContext }).user;
      const path = req.originalUrl.split("?")[0] ?? req.originalUrl;
      const entityType = resolveEntityType(path);
      const entityId = resolveEntityId(path);

      // Audit writes are intentionally best-effort: the response has already
      // been sent, and a logging failure must never break the API call.
      db.auditLog
        .create({
          data: {
            actorId: context?.userId ?? null,
            actorRole: context?.role ?? null,
            companyId: context?.companyId ?? null,
            action: `${req.method} ${path}`,
            entityType,
            entityId,
            method: req.method,
            path,
            statusCode: res.statusCode,
            requestId: (res.locals.requestId as string | undefined) ?? null,
          },
        })
        .catch((error) => {
          console.error(
            JSON.stringify({
              level: "error",
              message: "Failed to write audit log",
              requestId: res.locals.requestId,
              method: req.method,
              path,
              statusCode: res.statusCode,
              error: error instanceof Error ? error.message : String(error),
            }),
          );
        });
    });

    return next();
  };
}

export const audit = createAuditMiddleware();
