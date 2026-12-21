
import { z } from "zod";

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);

function hasCompleteCoordinatePair(data: {
  originLat?: number;
  originLng?: number;
  destinationLat?: number;
  destinationLng?: number;
}) {
  const originComplete =
    (data.originLat === undefined) === (data.originLng === undefined);
  const destinationComplete =
    (data.destinationLat === undefined) ===
    (data.destinationLng === undefined);

  return originComplete && destinationComplete;
}

const coordinatesShape = {
  originLat: latitude.optional(),
  originLng: longitude.optional(),
  destinationLat: latitude.optional(),
  destinationLng: longitude.optional(),
};

export const createTripSchema = z
  .object({
    driverId: z.string().uuid(),
    vehicleId: z.string().uuid(),
    origin: z.string().trim().min(1).max(150),
    destination: z.string().trim().min(1).max(150),
    ...coordinatesShape,
    departureAt: z.coerce.date(),
    arrivalAt: z.coerce.date(),
  })
  .refine(
    (data) => data.arrivalAt > data.departureAt,
    {
      message: "Arrival time must be later than departure time",
      path: ["arrivalAt"],
    }
  )
  .refine(hasCompleteCoordinatePair, {
    message: "Latitude and longitude must be provided together",
    path: ["originLat"],
  });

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
    ...coordinatesShape,
    departureAt: z.coerce.date().optional(),
    arrivalAt: z.coerce.date().optional(),
    status: z
      .enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"])
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  })
  .refine(hasCompleteCoordinatePair, {
    message: "Latitude and longitude must be provided together",
    path: ["originLat"],
  });
  
export type UpdateTripInput = z.infer<typeof updateTripSchema>;

