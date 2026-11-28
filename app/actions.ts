"use server";

import { revalidatePath } from "next/cache";
import { readSupabaseConfig } from "@/lib/config";
import { todayISO, validateRange } from "@/lib/dates";
import { fetchWeather } from "@/lib/weather";
import { generatePlan } from "@/lib/generate";
import {
  GENERIC_FAILURE,
  GenerateInputSchema,
  planCoversRange,
} from "@/lib/plan";
import { createServerClient } from "@/lib/supabase";

export type ActionResult =
  | { ok: true; id: string }
  | { ok: false; message: string };

export async function createPlan(input: unknown): Promise<ActionResult> {
  const config = readSupabaseConfig();
  if (!config.ok) {
    return { ok: false, message: `Missing setting: ${config.setting}` };
  }

  const parsed = GenerateInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Pick a place and both dates." };
  }
  const data = parsed.data;

  const today = todayISO();
  const range = validateRange(data.start, data.end, today);
  if (!range.ok) return { ok: false, message: range.message };

  const weather = await fetchWeather(
    data.place.lat,
    data.place.lon,
    data.start,
    data.end,
    today,
  );

  let generated;
  try {
    generated = await generatePlan(data, weather);
  } catch {
    return { ok: false, message: GENERIC_FAILURE };
  }
  if (!planCoversRange(generated.plan, data.start, data.end)) {
    return { ok: false, message: GENERIC_FAILURE };
  }

  const supabase = createServerClient(config.url, config.key);
  const { data: inserted, error } = await supabase
    .from("plans")
    .insert({
      place: data.place.name,
      country: data.place.country ?? null,
      lat: data.place.lat,
      lon: data.place.lon,
      timezone: data.place.timezone ?? null,
      start_date: data.start,
      end_date: data.end,
      preference: data.preference?.trim() || null,
      source: generated.source,
      plan: generated.plan,
    })
    .select("id")
    .single();

  if (error) {
    return { ok: false, message: `Could not save to Supabase: ${error.message}` };
  }

  revalidatePath("/");
  return { ok: true, id: inserted.id };
}
