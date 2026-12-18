
import { prisma } from "../../config/database";
import { hashPassword, comparePassword } from "../../utils/password";
import { ApiError } from "../../utils/api-error";
import type {
  RegisterInput,
  LoginInput,
  UpdateProfileInput,
  ChangePasswordInput,
} from "./auth.validation";
import { generateAccessToken } from "../../utils/jwt";
import { issueRefreshToken } from "./refresh-token.service";

type DatabaseClient = typeof prisma;

export async function loginUser(
  input: LoginInput,
  db: DatabaseClient = prisma,
) {
  const user = await db.user.findUnique({
    where: {
      email: input.email,
    },
  });

  if (!user || !user.isActive || !user.passwordHash) {
    throw new ApiError(401, "Invalid email or password");
  }

  const isPasswordValid = await comparePassword(
    input.password,
    user.passwordHash,
  );

  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid email or password");
  }

  const accessToken = generateAccessToken({
    userId: user.id,
    role: user.role,
    companyId: user.companyId,
  });

  const refreshToken = await issueRefreshToken(user.id, db);

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
    },
  };
}

export async function registerUser(
  input: RegisterInput,
  db: DatabaseClient = prisma,
) {
  const existingUser = await db.user.findUnique({
    where: {
      email: input.email,
    },
  });

  if (existingUser) {
    throw new ApiError(409, "Email is already registered");
  }

  const passwordHash = await hashPassword(input.password);

  const user = await db.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash,
      role: "PASSENGER",
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  return user;
}

export async function updateProfile(
  userId: string,
  input: UpdateProfileInput,
  db: DatabaseClient = prisma,
) {
  const user = await db.user.findUnique({ where: { id: userId } });

  if (!user || !user.isActive) {
    throw new ApiError(404, "User not found");
  }

  return db.user.update({
    where: { id: userId },
    data: { name: input.name },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      companyId: true,
    },
  });
}

export async function changePassword(
  userId: string,
  input: ChangePasswordInput,
  db: DatabaseClient = prisma,
) {
  const user = await db.user.findUnique({ where: { id: userId } });

  if (!user || !user.isActive || !user.passwordHash) {
    throw new ApiError(400, "Password change is not available for this account");
  }

  const isCurrentValid = await comparePassword(
    input.currentPassword,
    user.passwordHash,
  );

  if (!isCurrentValid) {
    throw new ApiError(401, "Current password is incorrect");
  }

  const passwordHash = await hashPassword(input.newPassword);
  const now = new Date();

  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash } }),
    // Revoke all refresh tokens so other sessions must re-authenticate.
    db.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);

  return { id: userId };
}
