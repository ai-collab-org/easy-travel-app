import { z } from "zod";
import { eachDate } from "./dates.ts";

export const WeatherSchema = z.object({
  tmax: z.number(),
  tmin: z.number(),
  code: z.number(),
  precip: z.number().nullable(),
});

export const ItineraryStopSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(["restaurant", "attraction"]),
});

export const RoutePointSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(["origin", "airport", "hotel", "restaurant", "attraction"]),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

export const RouteCoordinateSchema = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

export const DaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weather: WeatherSchema.nullable(),
  meals: z.array(z.string().min(1)).min(1),
  travelTime: z.string().min(1),
  cost: z.number().positive(),
  sightseeing: z.string().min(1),
  stops: z.array(ItineraryStopSchema).optional(),
  hotelId: z.string().min(1).nullable().optional(),
  commuteType: z.enum(["car", "fly_then_rent"]).nullable().optional(),
  actualTravelTime: z.number().int().min(0).nullable().optional(),
  routeStatus: z.enum(["ready", "unavailable", "no_stops"]).nullable().optional(),
  routeDurationSeconds: z.number().int().min(0).nullable().optional(),
  routeDistanceMeters: z.number().min(0).nullable().optional(),
  routePoints: z.array(RoutePointSchema).optional(),
  routeGeometry: z.array(RouteCoordinateSchema).nullable().optional(),
  unmatchedStops: z.array(z.string()).optional(),
  routeMessage: z.string().nullable().optional(),
  routeUrl: z.string().url().nullable().optional(),
});

export const PlanSchema = z.object({
  summary: z.string().min(1),
  days: z.array(DaySchema).min(1),
});

export type Plan = z.infer<typeof PlanSchema>;
export type Day = z.infer<typeof DaySchema>;
export type DayWeather = z.infer<typeof WeatherSchema>;
export type RoutePoint = z.infer<typeof RoutePointSchema>;

export function planCoversRange(
  plan: Plan,
  start: string,
  end: string,
): boolean {
  const expected = eachDate(start, end);
  if (expected.length !== plan.days.length) return false;
  return expected.every((date, i) => plan.days[i].date === date);
}

export const WEATHER_MISSING =
  "Weather information is not available for these dates";

export const GENERIC_FAILURE = "Application is not able to cater your request";
