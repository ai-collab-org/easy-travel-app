import type { HotelOffer, HotelSnapshot } from "./hotel.ts";
import type { PlanRow } from "./screen.ts";
import type { RouteLocation } from "./input.ts";
import type { Plan } from "./plan.ts";

function serverConfig() {
  const base = (process.env.PYTHON_API_URL ?? "").replace(/\/+$/, "");
  const token = process.env.INTERNAL_API_TOKEN ?? "";
  return { base, token };
}

async function readError(res: Response): Promise<string> {
  try {
    const json = (await res.json()) as {
      error?: { message?: string };
      detail?: string;
    };
    return json.error?.message ?? json.detail ?? `Request failed (${res.status}).`;
  } catch {
    return `Request failed (${res.status}).`;
  }
}

export type PlansResult =
  | { ok: true; rows: PlanRow[] }
  | { ok: false; setting?: string; message?: string };

export type PlaceSuggestion = {
  placeId: string;
  name: string;
  address: string;
  country: string | null;
  admin1: string | null;
  lat: number | null;
  lon: number | null;
  timezone: string | null;
  source: "geoapify";
};

export async function fetchPlansServer(limit = 20): Promise<PlansResult> {
  const { base, token } = serverConfig();
  if (!base) return { ok: false, setting: "PYTHON_API_URL" };
  try {
    const res = await fetch(`${base}/api/v1/plans?limit=${limit}`, {
      headers: token ? { "X-Internal-Token": token } : {},
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    return { ok: true, rows: (await res.json()) as PlanRow[] };
  } catch {
    return { ok: false, message: "The Python backend is not reachable." };
  }
}

export async function apiCreatePlan(
  input: unknown,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  try {
    const res = await fetch("/api/backend/plans", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    const json = (await res.json()) as { id?: string };
    if (!json.id) return { ok: false, message: "The backend did not save a plan." };
    return { ok: true, id: json.id };
  } catch {
    return { ok: false, message: "The Python backend is not reachable." };
  }
}

export async function apiRefinePlan(
  planId: string,
  body: { message: string; overrides?: Record<string, unknown> },
): Promise<{ ok: true; row: PlanRow } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/backend/plans/${planId}/refine`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    const json = (await res.json()) as { id?: string; plan?: PlanRow };
    if (!json.id || !json.plan) {
      return { ok: false, message: "The backend did not return a refined plan." };
    }
    return { ok: true, row: json.plan };
  } catch {
    return { ok: false, message: "The Python backend is not reachable." };
  }
}

export async function apiSearchHotels(body: unknown): Promise<
  | { ok: true; offers: HotelOffer[] }
  | { ok: false; message: string }
> {
  try {
    const res = await fetch("/api/backend/hotels/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    const json = (await res.json()) as { offers?: HotelOffer[] };
    return { ok: true, offers: json.offers ?? [] };
  } catch {
    return { ok: false, message: "The hotel search is not reachable." };
  }
}

export async function apiSearchRouteLocations(
  query: string,
  options: {
    airportOnly: boolean;
    near?: { lat: number; lon: number } | null;
    destination?: string;
  },
  signal?: AbortSignal,
): Promise<
  | { ok: true; results: RouteLocation[] }
  | { ok: false; message: string }
> {
  const params = new URLSearchParams({
    q: query,
    airportOnly: String(options.airportOnly),
  });
  if (options.destination) params.set("destination", options.destination);
  if (options.near) {
    params.set("nearLat", String(options.near.lat));
    params.set("nearLon", String(options.near.lon));
  }
  try {
    const res = await fetch(`/api/backend/route-locations?${params}`, { signal });
    if (!res.ok) return { ok: false, message: await readError(res) };
    const json = (await res.json()) as { results?: RouteLocation[] };
    return { ok: true, results: json.results ?? [] };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    return { ok: false, message: "Starting-location search is unavailable." };
  }
}

export async function apiSearchPlaces(
  query: string,
  signal?: AbortSignal,
): Promise<
  | { ok: true; results: PlaceSuggestion[] }
  | { ok: false; message: string }
> {
  try {
    const res = await fetch(
      `/api/backend/places?q=${encodeURIComponent(query)}`,
      { signal },
    );
    if (!res.ok) return { ok: false, message: await readError(res) };
    const json = (await res.json()) as { results?: PlaceSuggestion[] };
    return { ok: true, results: json.results ?? [] };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    return { ok: false, message: "Destination search is unavailable." };
  }
}

export async function apiVerifyHotel(
  planId: string,
  offer: HotelOffer,
): Promise<
  | { ok: true; hotel: HotelSnapshot; hotels: HotelSnapshot[]; plan?: Plan }
  | { ok: false; message: string }
> {
  try {
    const res = await fetch(`/api/backend/plans/${planId}/hotel`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(offer),
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    const json = (await res.json()) as {
      hotel?: HotelSnapshot;
      hotels?: HotelSnapshot[];
      plan?: Plan;
    };
    if (!json.hotel) return { ok: false, message: "The price was not verified." };
    return {
      ok: true,
      hotel: json.hotel,
      hotels: json.hotels ?? [json.hotel],
      plan: json.plan,
    };
  } catch {
    return { ok: false, message: "The price check is not reachable." };
  }
}

export async function apiSetDayHotel(
  planId: string,
  date: string,
  hotelId: string | null,
): Promise<{ ok: true; row: PlanRow } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/backend/plans/${planId}/day-hotel`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ date, hotelId }),
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    const json = (await res.json()) as PlanRow;
    if (!json?.id || !json?.plan) {
      return { ok: false, message: "The backend did not return the updated plan." };
    }
    return { ok: true, row: json };
  } catch {
    return { ok: false, message: "The day hotel update is not reachable." };
  }
}

export function exportHref(planId: string, format: "xlsx" | "pdf"): string {
  return `/api/backend/plans/${planId}/exports/${format}`;
}

export async function apiFetchPlanRow(
  planId: string,
): Promise<{ ok: true; row: unknown } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/backend/plans/${planId}`);
    if (!res.ok) return { ok: false, message: await readError(res) };
    return { ok: true, row: await res.json() };
  } catch {
    return { ok: false, message: "The plan is not reachable." };
  }
}

export async function apiRequestApproval(
  planId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/backend/plans/${planId}/approval-request`, {
      method: "POST",
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    return { ok: true };
  } catch {
    return { ok: false, message: "The approval request is not reachable." };
  }
}

export type AgentEvent =
  | { type: "run_started"; message?: string }
  | { type: "tool_started"; tool: string; args?: Record<string, unknown> }
  | { type: "tool_result"; tool: string; status: "ok" | "error"; summary: string }
  | { type: "plan_ready"; plan: unknown }
  | { type: "partial_plan"; plan: unknown; message?: string }
  | { type: "error"; message: string };

export async function streamAgentRun(
  input: unknown,
  onEvent: (event: AgentEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch("/api/backend/plans/stream", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify(input),
    signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(await readError(res));
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";
    for (const chunk of chunks) {
      const data = chunk
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("");
      if (!data) continue;
      try {
        onEvent(JSON.parse(data) as AgentEvent);
      } catch {
        /* ignore malformed heartbeat */
      }
    }
  }
}

export async function apiStartCheckout(
  planId: string,
  payload: unknown,
): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/backend/plans/${planId}/checkout`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    const json = (await res.json()) as { url?: string };
    if (!json.url) return { ok: false, message: "The payment page was not created." };
    return { ok: true, url: json.url };
  } catch {
    return { ok: false, message: "The payment service is not reachable." };
  }
}

export async function apiCompleteCheckout(
  planId: string,
  payload: unknown,
): Promise<
  | { ok: true; booking: import("./hotel.ts").Booking; emailSent: boolean }
  | { ok: false; message: string }
> {
  try {
    const res = await fetch(`/api/backend/plans/${planId}/checkout/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    const json = (await res.json()) as {
      booking?: import("./hotel.ts").Booking;
      emailSent?: boolean;
    };
    if (!json.booking) return { ok: false, message: "The booking was not saved." };
    return { ok: true, booking: json.booking, emailSent: Boolean(json.emailSent) };
  } catch {
    return { ok: false, message: "The booking service is not reachable." };
  }
}

export async function apiFetchBooking(
  planId: string,
): Promise<
  | { ok: true; booking: import("./hotel.ts").Booking | null }
  | { ok: false; message: string }
> {
  try {
    const res = await fetch(`/api/backend/plans/${planId}/bookings`, {
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    const json = (await res.json()) as {
      booking?: import("./hotel.ts").Booking | null;
    };
    return { ok: true, booking: json.booking ?? null };
  } catch {
    return { ok: false, message: "The booking service is not reachable." };
  }
}

export async function apiEmailPlan(
  planId: string,
  email: string,
  format: "xlsx" | "pdf",
): Promise<{ ok: true; email: string } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/backend/plans/${planId}/email`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, format }),
    });
    if (!res.ok) return { ok: false, message: await readError(res) };
    const json = (await res.json()) as { email?: string };
    return { ok: true, email: json.email ?? email };
  } catch {
    return { ok: false, message: "The email service is not reachable." };
  }
}
