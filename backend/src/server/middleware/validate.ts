import type { NextFunction, Request, Response } from "express";
import { z, type ZodSchema } from "zod";

export function validate(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: result.error.issues[0]?.message ?? "Invalid request body",
      });
      return;
    }

    req.body = result.data;
    next();
  };
}

const positionSchema = z.object({
  from_node: z.string().min(1),
  to_node: z.string().min(1),
  progress_percent: z.number().min(0).max(100),
  lat: z.number(),
  lng: z.number(),
});

export const createTrainSchema = z.object({
  train_id: z.string().min(1),
  name: z.string().min(1),
  type: z.string().min(1),
  length_meters: z.number().positive(),
  max_speed_kmh: z.number().positive(),
  route: z.array(z.string().min(1)).min(2),
  position: positionSchema,
  scheduled_departure: z.coerce.date(),
  actual_departure: z.coerce.date(),
  color: z.string().min(1),
}).passthrough();

export const createTrackSchema = z.object({
  segment_id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  distance_km: z.number().positive(),
  max_speed_kmh: z.number().positive(),
  capacity: z.number().int().positive(),
  direction: z.enum(["ONE_WAY", "BIDIRECTIONAL"]),
});

export const scenarioSchema = z.object({
  segment_id: z.string().min(1),
  status: z.enum(["OPEN", "CONGESTED", "BLOCKED"]),
});

export const trainSpeedSchema = z.object({
  speed_kmh: z.number().nonnegative(),
});

export const trainStatusSchema = z.object({
  status: z.string().min(1),
});

export const trackStatusSchema = z.object({
  status: z.enum(["OPEN", "CONGESTED", "BLOCKED"]),
});

export const rerouteDecisionSchema = z.object({
  decision: z.enum(["accept", "reject"]),
});
