import { z } from "zod";

export const getAuditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  method: z.enum(["POST", "PUT", "PATCH", "DELETE"]).optional(),
  statusCode: z.coerce.number().int().min(100).max(599).optional(),
  statusClass: z.enum(["2xx", "4xx", "5xx"]).optional(),
  entityType: z.string().trim().min(1).max(100).optional(),
  search: z.string().trim().min(1).max(200).optional(),
});

export type GetAuditLogsQuery = z.infer<typeof getAuditLogsQuerySchema>;
