import type { HotelSnapshot } from "./hotel.ts";
import type { Plan } from "./plan.ts";
import type { Currency } from "./money.ts";

export type PlanPreferences = {
  interests?: string[];
  pace?: string;
};

export type PlanRow = {
  id: string;
  created_at: string;
  place: string;
  country: string | null;
  place_id: string | null;
  lat: number;
  lon: number;
  timezone: string | null;
  start_date: string;
  end_date: string;
  preference: string | null;
  source: "model" | "demo";
  plan: Plan;
  adults: number;
  children_ages: number[];
  rooms: number;
  purpose: "leisure" | "work";
  preferences: PlanPreferences;
  nationality: string;
  currency: Currency;
  budget_min: number | null;
  budget_max: number | null;
  hotel: HotelSnapshot | null;
};

export type ScreenState =
  | { kind: "missing-setting"; setting: string }
  | { kind: "supabase-error"; message: string }
  | { kind: "empty" }
  | { kind: "ready"; rows: PlanRow[] };

export function resolveScreen(
  config: { ok: true } | { ok: false; setting: string },
  error: string | null,
  rows: PlanRow[],
): ScreenState {
  if (!config.ok) return { kind: "missing-setting", setting: config.setting };
  if (error) return { kind: "supabase-error", message: error };
  if (rows.length === 0) return { kind: "empty" };
  return { kind: "ready", rows };
}
