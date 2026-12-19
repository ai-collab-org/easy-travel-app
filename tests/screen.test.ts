import assert from "node:assert/strict";
import test from "node:test";
import {
  earliestPlansPerPlace,
  resolveScreen,
  type PlanRow,
} from "../lib/screen.ts";

const row: PlanRow = {
  id: "00000000-0000-0000-0000-000000000001",
  created_at: "2026-11-27T00:00:00Z",
  place: "Lisbon",
  country: "Portugal",
  place_id: "ChIJ_test",
  lat: 38.7,
  lon: -9.1,
  timezone: "Europe/Lisbon",
  start_date: "2026-12-10",
  end_date: "2026-12-12",
  preference: "Leisure trip",
  source: "model",
  plan: {
    summary: "A short plan.",
    days: [
      {
        date: "2026-12-10",
        weather: null,
        meals: ["a slow breakfast"],
        travelTime: "20 min between stops",
        cost: 55,
        sightseeing: "A walk.",
      },
    ],
  },
  adults: 2,
  children_ages: [8],
  rooms: 1,
  purpose: "leisure",
  preferences: { interests: ["food"], pace: "relaxed" },
  nationality: "IN",
  currency: "USD",
  budget_min: null,
  budget_max: null,
  hotel_offers: null,
  recommended_hotel_id: null,
  agent_status: "complete",
  agent_trace: [],
  hotel: null,
};

test("a missing URL names the URL setting", () => {
  const state = resolveScreen(
    { ok: false, setting: "NEXT_PUBLIC_SUPABASE_URL" },
    null,
    [],
  );
  assert.deepEqual(state, {
    kind: "missing-setting",
    setting: "NEXT_PUBLIC_SUPABASE_URL",
  });
});

test("a missing key names the key setting", () => {
  const state = resolveScreen(
    { ok: false, setting: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" },
    null,
    [],
  );
  assert.deepEqual(state, {
    kind: "missing-setting",
    setting: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  });
});

test("a failed call is not reported as empty", () => {
  const state = resolveScreen({ ok: true }, "boom", []);
  assert.equal(state.kind, "supabase-error");
});

test("an empty table is reported as empty", () => {
  const state = resolveScreen({ ok: true }, null, []);
  assert.equal(state.kind, "empty");
});

test("rows are returned as ready", () => {
  const state = resolveScreen({ ok: true }, null, [row]);
  assert.equal(state.kind, "ready");
  if (state.kind === "ready") assert.equal(state.rows[0].place, "Lisbon");
});

test("earlier plans lists only the earliest row per place", () => {
  const newer = { ...row, id: "newer", created_at: "2026-12-01T00:00:00Z" };
  const older = { ...row, id: "older", created_at: "2026-11-01T00:00:00Z" };
  const other = {
    ...row,
    id: "other",
    place: "Porto",
    created_at: "2026-11-15T00:00:00Z",
  };
  const earliest = earliestPlansPerPlace([newer, other, older]);
  assert.deepEqual(
    earliest.map((item) => item.id).sort(),
    ["older", "other"],
  );
});
