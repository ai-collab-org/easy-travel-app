import assert from "node:assert/strict";
import test from "node:test";
import { PlanSchema, planCoversRange, WEATHER_MISSING } from "../lib/plan.ts";

const valid = {
  summary: "Two days in Lisbon.",
  days: [
    {
      date: "2026-12-10",
      weather: { tmax: 18, tmin: 11, code: 2, precip: 10 },
      hotel: { name: "Casa Verde", area: "Old Town", band: "mid" },
      meals: ["a bakery stop", "market lunch"],
      travelTime: "20 min between stops",
      costUSD: 120,
      sightseeing: "A walk through the old streets.",
    },
    {
      date: "2026-12-11",
      weather: null,
      hotel: { name: "Terrace Nine", area: "Riverside", band: "budget" },
      meals: ["breakfast at the guesthouse"],
      travelTime: "25 min between stops",
      costUSD: 95,
      sightseeing: `A slow day. ${WEATHER_MISSING}.`,
    },
  ],
};

test("accepts a valid plan", () => {
  assert.equal(PlanSchema.safeParse(valid).success, true);
});

test("strips a stray numeric hotel price from model output", () => {
  const withPrice = structuredClone(valid) as unknown as {
    days: { hotel: Record<string, unknown> }[];
  };
  withPrice.days[0].hotel.priceUSD = 180;
  const parsed = PlanSchema.parse(withPrice);
  assert.equal("priceUSD" in (parsed.days[0].hotel as object), false);
});

test("rejects an unknown band", () => {
  const broken = structuredClone(valid);
  broken.days[0].hotel.band = "luxury";
  assert.equal(PlanSchema.safeParse(broken).success, false);
});

test("rejects a negative cost", () => {
  const broken = structuredClone(valid);
  broken.days[0].costUSD = -5;
  assert.equal(PlanSchema.safeParse(broken).success, false);
});

test("rejects a day with no meals", () => {
  const broken = structuredClone(valid);
  broken.days[0].meals = [];
  assert.equal(PlanSchema.safeParse(broken).success, false);
});

test("range coverage is order-sensitive", () => {
  const parsed = PlanSchema.parse(valid);
  assert.equal(planCoversRange(parsed, "2026-12-10", "2026-12-11"), true);
  assert.equal(planCoversRange(parsed, "2026-12-10", "2026-12-12"), false);
  assert.equal(planCoversRange(parsed, "2026-12-09", "2026-12-11"), false);
});
