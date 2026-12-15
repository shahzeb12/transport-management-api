import { prisma } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import type { GetUsersQuery } from "./user.validation";

export function buildUsersWhere(
  currentUser: {
    userId: string;
    role: string;
    companyId: string | null;
  },
  search?: string
) {
  if (currentUser.role === "COMPANY_ADMIN" && !currentUser.companyId) {
    throw new ApiError(
      403,
      "Company administrator is not assigned to a company"
    );
  }

  return {
    ...(currentUser.role === "COMPANY_ADMIN"
      ? { companyId: currentUser.companyId }
      : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { email: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
}

export async function getUsers(
  query: GetUsersQuery,
  currentUser: {
    userId: string;
    role: string;
    companyId: string | null;
  }
) {
  const { page, limit, search } = query;
if (currentUser.role === "COMPANY_ADMIN" && !currentUser.companyId) {
  throw new ApiError(
    403,
    "Company administrator is not assigned to a company"
  );
}

  const where = buildUsersWhere(currentUser, search);

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        companyId: true,
        createdAt: true,
      },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: {
        createdAt: "desc",
      },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
