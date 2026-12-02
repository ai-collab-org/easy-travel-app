"use server";

import { revalidatePath } from "next/cache";
import { readSupabaseConfig } from "@/lib/config";
import { todayISO, validateRange } from "@/lib/dates";
import { geocodePlace } from "@/lib/geo";
import { fetchWeather } from "@/lib/weather";
import { generatePlan } from "@/lib/generate";
import {
  GENERIC_FAILURE,
  planCoversRange,
} from "@/lib/plan";
import {
  CreatePlanInputSchema,
  preferenceSummary,
  splitOccupancies,
  type Occupancy,
} from "@/lib/input";
import {
  HotelOfferSchema,
  HotelSnapshotSchema,
  type HotelSnapshot,
} from "@/lib/hotel";
import { HotelApiError, prebookOffer } from "@/lib/nuitee";
import { createServerClient } from "@/lib/supabase";
import type { PlanRow } from "@/lib/screen";

export type ActionResult =
  | { ok: true; id: string }
  | { ok: false; message: string };

export async function createPlan(input: unknown): Promise<ActionResult> {
  const config = readSupabaseConfig();
  if (!config.ok) {
    return { ok: false, message: `Missing setting: ${config.setting}` };
  }

  const parsed = CreatePlanInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Check the trip details and try again." };
  }
  const data = parsed.data;

  const today = todayISO();
  const range = validateRange(data.start, data.end, today);
  if (!range.ok) return { ok: false, message: range.message };

  const split = splitOccupancies(data.adults, data.childrenAges, data.rooms);
  if (!split.ok) return { ok: false, message: split.message };

  const resolved =
    typeof data.place.lat === "number" && typeof data.place.lon === "number"
      ? {
          lat: data.place.lat,
          lon: data.place.lon,
          timezone: data.place.timezone ?? null,
          country: data.place.country ?? null,
        }
      : await (async () => {
          const geo = await geocodePlace(data.place.name, data.place.address);
          if (!geo) return null;
          return {
            lat: geo.lat,
            lon: geo.lon,
            timezone: geo.timezone,
            country: data.place.country ?? geo.country,
          };
        })();

  if (!resolved) {
    return {
      ok: false,
      message: "Could not locate that place. Pick it from the list again.",
    };
  }

  const weather = await fetchWeather(
    resolved.lat,
    resolved.lon,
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
      country: resolved.country ?? null,
      place_id: data.place.placeId,
      lat: resolved.lat,
      lon: resolved.lon,
      timezone: resolved.timezone ?? null,
      start_date: data.start,
      end_date: data.end,
      preference: preferenceSummary(data.interests, data.pace, data.purpose),
      adults: data.adults,
      children_ages: data.childrenAges,
      rooms: data.rooms,
      purpose: data.purpose,
      preferences: { interests: data.interests, pace: data.pace },
      nationality: data.nationality,
      currency: data.currency,
      budget_min: data.budgetMin ?? null,
      budget_max: data.budgetMax ?? null,
      hotel: null,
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

export type HotelActionResult =
  | { ok: true; hotel: HotelSnapshot }
  | { ok: false; message: string };

export async function verifyHotel(
  planId: string,
  offerInput: unknown,
): Promise<HotelActionResult> {
  const config = readSupabaseConfig();
  if (!config.ok) {
    return { ok: false, message: `Missing setting: ${config.setting}` };
  }
  const parsed = HotelOfferSchema.safeParse(offerInput);
  if (!parsed.success) {
    return { ok: false, message: "That hotel offer is not valid. Search again." };
  }
  const offer = parsed.data;

  const supabase = createServerClient(config.url, config.key);
  const { data, error } = await supabase
    .from("plans")
    .select("id, adults, children_ages, rooms, start_date, end_date, currency")
    .eq("id", planId)
    .single();

  if (error || !data) {
    return { ok: false, message: "That plan was not found. Refresh the page." };
  }
  const row = data as Pick<
    PlanRow,
    | "id"
    | "adults"
    | "children_ages"
    | "rooms"
    | "start_date"
    | "end_date"
    | "currency"
  >;
  const split = splitOccupancies(
    row.adults,
    Array.isArray(row.children_ages) ? row.children_ages : [],
    row.rooms,
  );
  if (!split.ok) {
    return { ok: false, message: split.message };
  }

  let prebook;
  try {
    prebook = await prebookOffer(offer.offerId, row.currency);
  } catch (err) {
    const message =
      err instanceof HotelApiError
        ? err.message
        : "Could not verify this price. Search again.";
    return { ok: false, message };
  }

  const nights = Math.max(1, offer.nights);
  const snapshot = HotelSnapshotSchema.parse({
    ...offer,
    searchTotal: offer.total,
    total: prebook.total,
    perNight: Math.round((prebook.total / nights) * 100) / 100,
    prebookId: prebook.prebookId,
    prebookTotal: prebook.total,
    currency: prebook.currency,
    priceDifferencePercent: prebook.priceDifferencePercent,
    verifiedAt: prebook.verifiedAt,
    guestSummary: split.summary.join(" · "),
  });

  const { error: updateError } = await supabase
    .from("plans")
    .update({ hotel: snapshot })
    .eq("id", planId);

  if (updateError) {
    return {
      ok: false,
      message: `Could not save the verified hotel: ${updateError.message}`,
    };
  }

  revalidatePath("/");
  return { ok: true, hotel: snapshot };
}

export type ClearHotelResult = { ok: boolean; message?: string };

export async function clearHotel(planId: string): Promise<ClearHotelResult> {
  const config = readSupabaseConfig();
  if (!config.ok) return { ok: false, message: `Missing ${config.setting}` };
  const supabase = createServerClient(config.url, config.key);
  const { error } = await supabase
    .from("plans")
    .update({ hotel: null })
    .eq("id", planId);
  if (error) return { ok: false, message: error.message };
  revalidatePath("/");
  return { ok: true };
}

export type OccupancyPreview = {
  ok: true;
  occupancies: Occupancy[];
  summary: string[];
} | { ok: false; message: string };
