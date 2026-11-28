import {
  BANDS,
  PlanSchema,
  type DayWeather,
  type GenerateInput,
  type Plan,
} from "./plan.ts";
import { demoPlan } from "./demo.ts";
import { eachDate } from "./dates.ts";

export class GenerationError extends Error {}

export function hasModelConfig(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    env.MODEL_API_KEY?.trim() &&
      env.MODEL_BASE_URL?.trim() &&
      env.MODEL_ID?.trim(),
  );
}

export async function generatePlan(
  input: GenerateInput,
  weather: Map<string, DayWeather>,
): Promise<{ plan: Plan; source: "model" | "demo" }> {
  if (!hasModelConfig()) {
    return { plan: demoPlan(input, weather), source: "demo" };
  }
  const plan = await callModel(input, weather);
  return { plan, source: "model" };
}

function buildPrompt(input: GenerateInput, weather: Map<string, DayWeather>) {
  const days = eachDate(input.start, input.end).map((date) => ({
    date,
    weather: weather.get(date) ?? null,
  }));

  return `Plan a trip. Reply with JSON only, no prose around it, matching exactly:
{"summary":string,"days":[{"date":"YYYY-MM-DD","weather":{"tmax":number,"tmin":number,"code":number,"precip":number|null}|null,"hotel":{"name":string,"area":string,"band":"budget"|"mid"|"premium"},"meals":string[],"travelTime":string,"costUSD":number,"sightseeing":string}]}

Rules, all mandatory:
- Write in English.
- Exactly one day object per date listed, in order, starting ${input.start} and ending ${input.end}.
- costUSD is ONE estimated number per person for that day, accommodation included. Never write a price, a rate, a per-night figure, a dollar amount, a quote, or availability anywhere else. The only number allowed is costUSD.
- hotel.band is exactly one of "budget", "mid", "premium". Never give a hotel a numeric price.
- meals: exactly 2 short suggestions, no prices. travelTime: one short string. sightseeing: 2 to 3 sentences of suggestions, not verified facts, no prices.
- Copy the weather value for each date exactly as given. If it is null, set it to null and do not describe the weather at all — the app prints its own unavailable note.
- Do not invent precise facts about named venues, ticket prices, or opening times.
- One destination only. Keep each day walkable and leave room to change it.

Place: ${input.place.name}${input.place.country ? `, ${input.place.country}` : ""}
Dates: ${input.start} to ${input.end}
Preference: ${input.preference?.trim() || "none given"}
Weather by date: ${JSON.stringify(days)}`;
}

const PRICE_IN_SENTENCE = /\$\s?\d|\b\d[\d,.]*\s?(usd|dollars)\b/i;
const PRICE_FRAGMENT = /\(?\s*\$[\d.,]+\s*\)?/g;

function stripPriceSentences(text: string): string {
  const kept = text
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !PRICE_IN_SENTENCE.test(sentence));
  const out = kept.join(" ").replace(/\s{2,}/g, " ").trim();
  return out || "A loose day with no fixed stops.";
}

function stripAmounts(text: string): string {
  return text.replace(PRICE_FRAGMENT, "").replace(/\s{2,}/g, " ").trim();
}

function normalise(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const obj = raw as { summary?: unknown; days?: unknown };
  if (!Array.isArray(obj.days)) return raw;

  const days = obj.days.map((item) => {
    if (!item || typeof item !== "object") return item;
    const day = item as Record<string, unknown>;
    const hotel =
      day.hotel && typeof day.hotel === "object"
        ? { ...(day.hotel as Record<string, unknown>) }
        : day.hotel;

    if (hotel && typeof hotel === "object") {
      const h = hotel as Record<string, unknown>;
      const band = h.band;
      if (typeof band === "string") {
        const clean = band.toLowerCase().trim() as (typeof BANDS)[number];
        h.band = BANDS.includes(clean) ? clean : band;
      }
    }

    const meals = Array.isArray(day.meals)
      ? day.meals.map((m) => String(m))
      : day.meals;
    const cost =
      typeof day.costUSD === "string" ? Number(day.costUSD) : day.costUSD;

    return { ...day, hotel, meals, costUSD: cost };
  });

  return { ...obj, days };
}

async function callModel(
  input: GenerateInput,
  weather: Map<string, DayWeather>,
): Promise<Plan> {
  const base = (process.env.MODEL_BASE_URL ?? "").trim().replace(/\/+$/, "");
  const key = (process.env.MODEL_API_KEY ?? "").trim();
  const model = (process.env.MODEL_ID ?? "").trim();

  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.5,
        max_tokens: 8192,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are a careful travel planner. You never present an estimate as a booked price and you never invent weather.",
          },
          { role: "user", content: buildPrompt(input, weather) },
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new GenerationError("Model request failed");
  }

  if (!res.ok) throw new GenerationError(`Model returned ${res.status}`);

  let content = "";
  let finish = "";
  try {
    const json = (await res.json()) as {
      choices?: { finish_reason?: string; message?: { content?: string } }[];
    };
    finish = json.choices?.[0]?.finish_reason ?? "";
    content = json.choices?.[0]?.message?.content ?? "";
  } catch {
    throw new GenerationError("Model response was not JSON");
  }

  if (finish === "length") {
    throw new GenerationError("Model output was truncated");
  }

  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  let raw: unknown;
  try {
    raw = JSON.parse(cleaned);
  } catch {
    throw new GenerationError("Model content was not JSON");
  }

  const parsed = PlanSchema.safeParse(normalise(raw));
  if (!parsed.success) throw new GenerationError("Model plan failed validation");

  const expected = eachDate(input.start, input.end);
  if (
    parsed.data.days.length !== expected.length ||
    parsed.data.days.some((day, i) => day.date !== expected[i])
  ) {
    throw new GenerationError("Model plan did not cover the range");
  }

  // The fetched weather is the only weather the plan may show (Q2, Q7).
  const days = parsed.data.days.map((day) => {
    const meals = day.meals
      .map((m) => stripAmounts(m))
      .filter((m) => m.length > 0);
    return {
      ...day,
      weather: weather.get(day.date) ?? null,
      meals: meals.length ? meals : ["a meal nearby"],
      sightseeing: stripPriceSentences(day.sightseeing),
    };
  });

  return {
    summary: stripPriceSentences(parsed.data.summary),
    days,
  };
}
