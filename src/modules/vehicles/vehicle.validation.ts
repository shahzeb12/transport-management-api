import { z } from "zod";

export const createVehicleSchema = z.object({
  registrationNo: z.string().trim().min(1).max(50),
  make: z.string().trim().max(100).optional(),
  model: z.string().trim().max(100).optional(),
  year: z.number().int().min(1900).max(new Date().getFullYear() + 1).optional(),
  capacity: z.number().int().positive(),
});

export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;

export const getVehiclesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type GetVehiclesQuery = z.infer<typeof getVehiclesQuerySchema>;

export const updateVehicleSchema = z
  .object({
    registrationNo: z.string().trim().min(1).max(50).optional(),
    make: z.string().trim().max(100).nullable().optional(),
    model: z.string().trim().max(100).nullable().optional(),
    year: z
      .number()
      .int()
      .min(1900)
      .max(new Date().getFullYear() + 1)
      .nullable()
      .optional(),
    capacity: z.number().int().positive().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });

export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;

export const updateVehicleLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export type UpdateVehicleLocationInput = z.infer<
  typeof updateVehicleLocationSchema
>;

