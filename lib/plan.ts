import { z } from "zod";
import { eachDate } from "./dates.ts";

export const WeatherSchema = z.object({
  tmax: z.number(),
  tmin: z.number(),
  code: z.number(),
  precip: z.number().nullable(),
});

export const DaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weather: WeatherSchema.nullable(),
  meals: z.array(z.string().min(1)).min(1),
  travelTime: z.string().min(1),
  cost: z.number().positive(),
  sightseeing: z.string().min(1),
  commuteType: z.enum(["car", "fly_then_rent"]).nullable().optional(),
  actualTravelTime: z.number().int().min(0).nullable().optional(),
  routeUrl: z.string().url().nullable().optional(),
});

export const PlanSchema = z.object({
  summary: z.string().min(1),
  days: z.array(DaySchema).min(1),
});

export type Plan = z.infer<typeof PlanSchema>;
export type Day = z.infer<typeof DaySchema>;
export type DayWeather = z.infer<typeof WeatherSchema>;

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
