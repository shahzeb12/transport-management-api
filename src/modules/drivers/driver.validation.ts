
import { z } from "zod";

export const createDriverSchema = z.object({
  licenseNo: z.string().trim().min(1).max(100),
  licenseType: z.string().trim().max(50).optional(),
  licenseExpiry: z.coerce.date().optional(),
  userId: z.string().uuid().optional(),
});

export type CreateDriverInput = z.infer<typeof createDriverSchema>;

export const getDriversQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().optional(),
  isAvailable: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type GetDriversQuery = z.infer<typeof getDriversQuerySchema>;

export const updateDriverSchema = z.object({
  licenseNo: z.string().trim().min(1).max(100).optional(),
  licenseType: z.string().trim().max(50).nullable().optional(),
  licenseExpiry: z.coerce.date().nullable().optional(),
  isAvailable: z.boolean().optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided" }
);

export type UpdateDriverInput = z.infer<typeof updateDriverSchema>;