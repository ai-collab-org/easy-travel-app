import { z } from "zod";
import { eachDate } from "./dates.ts";
import {
  INTEREST_VALUES,
  PACE_VALUES,
  type Interest,
  type Pace,
  type Purpose,
} from "./options.ts";
import { CURRENCY_VALUES } from "./money.ts";

export const PlaceInputSchema = z.object({
  placeId: z.string().trim().default(""),
  name: z.string().trim().min(1),
  address: z.string().trim().optional(),
  country: z.string().trim().optional(),
  lat: z.number().finite().optional(),
  lon: z.number().finite().optional(),
  timezone: z.string().optional(),
});

export type PlaceInput = z.infer<typeof PlaceInputSchema>;

export const RouteLocationSchema = z.object({
  name: z.string().trim().min(1).max(160),
  address: z.string().trim().max(320).default(""),
  lat: z.number().finite().min(-90).max(90),
  lon: z.number().finite().min(-180).max(180),
  isAirport: z.boolean(),
  osmKey: z.string().nullable().optional(),
  osmValue: z.string().nullable().optional(),
});

export type RouteLocation = z.infer<typeof RouteLocationSchema>;

export const CreatePlanInputSchema = z.object({
  place: PlaceInputSchema,
  start: z.string(),
  end: z.string(),
  startLocation: RouteLocationSchema,
  commuteMode: z.enum(["car", "fly_then_rent"]).optional().default("car"),
  adults: z.number().int().min(1).max(9),
  childrenAges: z.array(z.number().int().min(0).max(17)).max(8),
  rooms: z.number().int().min(1).max(5),
  purpose: z.enum(["leisure", "work"]),
  interests: z.array(z.enum(INTEREST_VALUES)).max(INTEREST_VALUES.length),
  pace: z.enum(PACE_VALUES),
  nationality: z.string().regex(/^[A-Z]{2}$/),
  currency: z.enum(CURRENCY_VALUES),
  budgetMin: z.number().min(0).optional().nullable(),
  budgetMax: z.number().positive().optional().nullable(),
}).superRefine((value, context) => {
  if (
    value.budgetMin != null &&
    value.budgetMax != null &&
    value.budgetMin > value.budgetMax
  ) {
    context.addIssue({
      code: "custom",
      message: "The minimum nightly budget cannot exceed the maximum.",
    });
  }
  if (value.commuteMode === "fly_then_rent" && !value.startLocation.isAirport) {
    context.addIssue({
      code: "custom",
      path: ["startLocation"],
      message: "Choose an arrival airport for fly-then-rent.",
    });
  }
});

export type CreatePlanInput = z.infer<typeof CreatePlanInputSchema>;

export type Occupancy = { adults: number; children: number[] };

export type OccupancyResult =
  | { ok: true; occupancies: Occupancy[]; summary: string[] }
  | { ok: false; message: string };

function splitEvenly(total: number, rooms: number): number[] {
  const base = Math.floor(total / rooms);
  const extra = total % rooms;
  return Array.from({ length: rooms }, (_, i) => base + (i < extra ? 1 : 0));
}

export function splitOccupancies(
  adults: number,
  childrenAges: number[],
  rooms: number,
): OccupancyResult {
  if (!Number.isInteger(adults) || adults < 1 || adults > 9) {
    return { ok: false, message: "Choose between 1 and 9 adults." };
  }
  if (!Number.isInteger(rooms) || rooms < 1 || rooms > 5) {
    return { ok: false, message: "Choose between 1 and 5 rooms." };
  }
  if (childrenAges.length > 8) {
    return { ok: false, message: "Up to 8 children are supported." };
  }
  for (const age of childrenAges) {
    if (!Number.isInteger(age) || age < 0 || age > 17) {
      return { ok: false, message: "Choose an age from 0 to 17 for every child." };
    }
  }
  const guests = adults + childrenAges.length;
  if (guests > 9) {
    return { ok: false, message: "Up to 9 guests are supported." };
  }
  if (rooms > adults) {
    return {
      ok: false,
      message: "Each room needs at least one adult. Reduce the rooms.",
    };
  }

  const adultSplit = splitEvenly(adults, rooms);
  const occupancies: Occupancy[] = adultSplit.map((a) => ({
    adults: a,
    children: [],
  }));
  childrenAges.forEach((age, i) => {
    occupancies[i % rooms].children.push(age);
  });

  const summary = occupancies.map((o, i) => {
    const childText =
      o.children.length === 0
        ? ""
        : ` + ${o.children.length} ${
            o.children.length === 1 ? "child" : "children"
          } (${o.children.join(", ")})`;
    return `Room ${i + 1}: ${o.adults} ${
      o.adults === 1 ? "adult" : "adults"
    }${childText}`;
  });

  return { ok: true, occupancies, summary };
}

export function nightsFor(start: string, end: string): number {
  return eachDate(start, end).length;
}

export function preferenceSummary(
  interests: Interest[],
  pace: Pace,
  purpose: Purpose,
): string {
  const list = interests.length ? interests.join(", ") : "no specific interests";
  return `${purpose === "work" ? "Work trip" : "Leisure trip"} · ${list} · ${pace} pace`;
}
