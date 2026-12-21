import { z } from "zod";

export const startSimulationSchema = z.object({
  speedKmh: z.number().min(1).max(120).default(40),
});

export type StartSimulationInput = z.infer<typeof startSimulationSchema>;

export const updateSimulationSpeedSchema = z.object({
  speedKmh: z.number().min(1).max(120),
});

export type UpdateSimulationSpeedInput = z.infer<
  typeof updateSimulationSpeedSchema
>;
