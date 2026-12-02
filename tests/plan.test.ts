import assert from "node:assert/strict";
import test from "node:test";
import { PlanSchema, planCoversRange, WEATHER_MISSING } from "../lib/plan.ts";

const valid = {
  summary: "Two days in Lisbon.",
  days: [
    {
      date: "2026-12-10",
      weather: { tmax: 18, tmin: 11, code: 2, precip: 10 },
      meals: ["a bakery stop", "market lunch"],
      travelTime: "20 min between stops",
      cost: 60,
      sightseeing: "A walk through the old streets.",
    },
    {
      date: "2026-12-11",
      weather: null,
      meals: ["breakfast at the guesthouse"],
      travelTime: "25 min between stops",
      cost: 45,
      sightseeing: `A slow day. ${WEATHER_MISSING}.`,
    },
  ],
};

test("accepts a valid v2 plan", () => {
  assert.equal(PlanSchema.safeParse(valid).success, true);
});

test("strips any hotel field the model invents", () => {
  const withHotel = structuredClone(valid) as unknown as {
    days: Record<string, unknown>[];
  };
  withHotel.days[0].hotel = { name: "Casa Verde", band: "mid" };
  const parsed = PlanSchema.parse(withHotel);
  assert.equal("hotel" in parsed.days[0], false);
});

test("rejects a negative cost", () => {
  const broken = structuredClone(valid);
  broken.days[0].cost = -5;
  assert.equal(PlanSchema.safeParse(broken).success, false);
});

test("rejects a day with no meals", () => {
  const broken = structuredClone(valid);
  broken.days[0].meals = [];
  assert.equal(PlanSchema.safeParse(broken).success, false);
});

test("range coverage is order-sensitive", () => {
  const plan = PlanSchema.parse(valid);
  assert.equal(planCoversRange(plan, "2026-12-10", "2026-12-11"), true);
  assert.equal(planCoversRange(plan, "2026-12-11", "2026-12-10"), false);
  assert.equal(planCoversRange(plan, "2026-12-10", "2026-12-12"), false);
});
