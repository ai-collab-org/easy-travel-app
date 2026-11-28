import type { Plan } from "./plan.ts";

export type PlanRow = {
  id: string;
  created_at: string;
  place: string;
  country: string | null;
  start_date: string;
  end_date: string;
  preference: string | null;
  source: "model" | "demo";
  plan: Plan;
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
