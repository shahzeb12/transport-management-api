
import { z } from "zod";

export const createTripSchema = z
  .object({
    driverId: z.string().uuid(),
    vehicleId: z.string().uuid(),
    origin: z.string().trim().min(1).max(150),
    destination: z.string().trim().min(1).max(150),
    departureAt: z.coerce.date(),
    arrivalAt: z.coerce.date(),
  })
  .refine(
    (data) => data.arrivalAt > data.departureAt,
    {
      message: "Arrival time must be later than departure time",
      path: ["arrivalAt"],
    }
  );

export type CreateTripInput = z.infer<typeof createTripSchema>;

export const getTripsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().optional(),
  status: z
    .enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"])
    .optional(),
  driverId: z.string().uuid().optional(),
  vehicleId: z.string().uuid().optional(),
});

export type GetTripsQuery = z.infer<typeof getTripsQuerySchema>;

export const updateTripSchema = z
  .object({
    origin: z.string().trim().min(1).max(150).optional(),
    destination: z.string().trim().min(1).max(150).optional(),
    departureAt: z.coerce.date().optional(),
    arrivalAt: z.coerce.date().optional(),
    status: z
      .enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"])
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });
  
export type UpdateTripInput = z.infer<typeof updateTripSchema>;

