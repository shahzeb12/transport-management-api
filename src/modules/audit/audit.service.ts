import { prisma } from "../../config/database";
import type { PrismaClient } from "../../../generated/prisma/client";
import { ApiError } from "../../utils/api-error";
import type { GetAuditLogsQuery } from "./audit.validation";

export async function getAuditLogs(
  query: GetAuditLogsQuery,
  currentUser: {
    companyId: string | null;
    role: string;
  },
  db: PrismaClient = prisma
) {
  if (currentUser.role !== "SUPER_ADMIN" && !currentUser.companyId) {
    throw new ApiError(403, "You are not assigned to a company");
  }

  const { page, limit, method, statusCode, statusClass, entityType, search } =
    query;

  const statusRange =
    statusClass === "2xx"
      ? { gte: 200, lt: 300 }
      : statusClass === "4xx"
        ? { gte: 400, lt: 500 }
        : statusClass === "5xx"
          ? { gte: 500, lt: 600 }
          : undefined;

  const where = {
    ...(currentUser.role !== "SUPER_ADMIN"
      ? { companyId: currentUser.companyId }
      : {}),
    ...(method ? { method } : {}),
    ...(statusCode !== undefined
      ? { statusCode }
      : statusRange
        ? { statusCode: statusRange }
        : {}),
    ...(entityType ? { entityType } : {}),
    ...(search
      ? {
          OR: [
            { path: { contains: search, mode: "insensitive" as const } },
            { action: { contains: search, mode: "insensitive" as const } },
            { entityId: { contains: search, mode: "insensitive" as const } },
            { actorId: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const skip = (page - 1) * limit;

  const [logs, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    db.auditLog.count({ where }),
  ]);

  return {
    data: logs,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
