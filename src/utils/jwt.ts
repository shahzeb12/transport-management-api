
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env";

const accessTokenPayloadSchema = z.object({
  userId: z.string().min(1),
  role: z.string().min(1),
  companyId: z.string().nullable(),
});

type AccessTokenPayload = z.infer<typeof accessTokenPayloadSchema>;

export function generateAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: "15m",
    algorithm: "HS256",
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"],
  });

  return accessTokenPayloadSchema.parse(decoded);
}
