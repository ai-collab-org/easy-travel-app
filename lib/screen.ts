import type { HotelOffer, HotelSnapshot } from "./hotel.ts";
import type { Plan } from "./plan.ts";
import type { Currency } from "./money.ts";
import type { RouteLocation } from "./input.ts";

export type PlanPreferences = {
  interests?: string[];
  pace?: string;
  commuteMode?: "car" | "fly_then_rent";
  startLocation?: RouteLocation;
};

export type AgentTraceEntry = {
  tool: string;
  status: "ok" | "error";
  summary: string;
  durationMs?: number;
};

export type ChatEntry = {
  role: "user" | "assistant";
  text: string;
  planId?: string;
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
  hotel_offers: HotelOffer[] | null;
  recommended_hotel_id: string | null;
  agent_status: "complete" | "partial" | "failed";
  agent_trace: AgentTraceEntry[];
  hotel: HotelSnapshot | null;
  hotels?: HotelSnapshot[] | null;
  chat?: ChatEntry[] | null;
  status?: "draft" | "pending_approval" | "finalized";
  approval_token?: string | null;
  approval_requested_at?: string | null;
  approval_decision?: "approved" | "rejected" | null;
  approval_decided_at?: string | null;
  approval_log?: unknown[];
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

export function earliestPlansPerPlace(rows: PlanRow[]): PlanRow[] {
  const earliest = new Map<string, PlanRow>();
  for (const row of rows) {
    const current = earliest.get(row.place);
    if (!current || (row.created_at ?? "") < (current.created_at ?? "")) {
      earliest.set(row.place, row);
    }
  }
  return [...earliest.values()];
}
