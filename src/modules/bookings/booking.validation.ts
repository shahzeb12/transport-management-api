
import { z } from "zod";
import { BookingStatus } from "../../../generated/prisma/client";

export const createBookingSchema = z.object({
  tripId: z.string().uuid("Invalid trip ID"),
  seats: z.number().int().min(1).max(10).default(1),
});

export const listBookingsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.nativeEnum(BookingStatus).optional(),
});

export const bookingIdSchema = z.object({
  id: z.string().uuid("Invalid booking ID"),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsSchema>;

