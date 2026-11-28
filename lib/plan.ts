import { z } from "zod";
import { eachDate } from "./dates.ts";

export const BANDS = ["budget", "mid", "premium"] as const;
export type Band = (typeof BANDS)[number];

export const WeatherSchema = z.object({
  tmax: z.number(),
  tmin: z.number(),
  code: z.number(),
  precip: z.number().nullable(),
});

export const HotelSchema = z.object({
  name: z.string().min(1),
  area: z.string().min(1),
  band: z.enum(BANDS),
});

export const DaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weather: WeatherSchema.nullable(),
  hotel: HotelSchema,
  meals: z.array(z.string().min(1)).min(1),
  travelTime: z.string().min(1),
  costUSD: z.number().positive(),
  sightseeing: z.string().min(1),
});

export const PlanSchema = z.object({
  summary: z.string().min(1),
  days: z.array(DaySchema).min(1),
});

export type Plan = z.infer<typeof PlanSchema>;
export type Day = z.infer<typeof DaySchema>;
export type DayWeather = z.infer<typeof WeatherSchema>;

export const PlaceInputSchema = z.object({
  name: z.string().min(1),
  country: z.string().optional(),
  lat: z.number().finite(),
  lon: z.number().finite(),
  timezone: z.string().optional(),
});

export const GenerateInputSchema = z.object({
  place: PlaceInputSchema,
  start: z.string(),
  end: z.string(),
  preference: z.string().trim().max(400).optional(),
});

export type GenerateInput = z.infer<typeof GenerateInputSchema>;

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

export const GENERIC_FAILURE =
  "Application is not able to cater your request";
