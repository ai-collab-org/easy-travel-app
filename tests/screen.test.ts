import assert from "node:assert/strict";
import test from "node:test";
import { resolveScreen, type PlanRow } from "../lib/screen.ts";

const row: PlanRow = {
  id: "00000000-0000-0000-0000-000000000001",
  created_at: "2026-11-27T00:00:00Z",
  place: "Lisbon",
  country: "Portugal",
  start_date: "2026-12-10",
  end_date: "2026-12-12",
  preference: null,
  source: "demo",
  plan: {
    summary: "A short plan.",
    days: [
      {
        date: "2026-12-10",
        weather: null,
        hotel: { name: "The Lantern House", area: "Old Town", band: "mid" },
        meals: ["a slow breakfast"],
        travelTime: "20 min between stops",
        costUSD: 120,
        sightseeing: "A walk.",
      },
    ],
  },
};

test("a missing URL names the URL setting", () => {
  const state = resolveScreen({ ok: false, setting: "NEXT_PUBLIC_SUPABASE_URL" }, null, []);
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
  const state = resolveScreen({ ok: true }, "permission denied for table plans", []);
  assert.equal(state.kind, "supabase-error");
  assert.equal(state.kind === "supabase-error" && state.message, "permission denied for table plans");
});

test("an empty result is its own state", () => {
  assert.deepEqual(resolveScreen({ ok: true }, null, []), { kind: "empty" });
});

test("rows make the screen ready", () => {
  const state = resolveScreen({ ok: true }, null, [row]);
  assert.equal(state.kind, "ready");
  assert.equal(state.kind === "ready" && state.rows.length, 1);
});

test("missing-setting wins over an error", () => {
  const state = resolveScreen({ ok: false, setting: "NEXT_PUBLIC_SUPABASE_URL" }, "boom", []);
  assert.equal(state.kind, "missing-setting");
});
