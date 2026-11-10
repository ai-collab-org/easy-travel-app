import assert from "node:assert/strict";
import test from "node:test";
import {
  BOARD_STATE_COPY,
  isQuiet,
  nextStage,
  resolveBoardState,
  resolveConfig,
  splitBoard,
  validateOutcome,
  type Loan,
} from "./board.ts";

function loan(overrides: Partial<Loan> = {}): Loan {
  return {
    id: 1,
    created_at: "2026-11-01T00:00:00Z",
    borrower_name: "Test Borrower",
    loan_reference: "L-1",
    phone: "+91 90000 00000",
    amount_owed: 1000,
    currency: "INR",
    due_date: "2026-10-01",
    stage: "to_call",
    last_caller: null,
    last_note: null,
    last_contact_at: null,
    promised_date: null,
    settled_at: null,
    history: [],
    ...overrides,
  };
}

test("missing settings name the exact environment variable", () => {
  const both = resolveConfig({});
  assert.equal(both.ok, false);
  assert.deepEqual(both.missing, [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ]);

  const one = resolveConfig({ url: "https://example.supabase.co" });
  assert.equal(one.ok, false);
  assert.deepEqual(one.missing, ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]);
});

test("the three failure states are distinct and never collapse to one blank page", () => {
  const missing = resolveBoardState({
    configOk: false,
    loading: false,
    error: null,
    activeCount: 0,
  });
  const failed = resolveBoardState({
    configOk: true,
    loading: false,
    error: "fetch failed",
    activeCount: 0,
  });
  const empty = resolveBoardState({
    configOk: true,
    loading: false,
    error: null,
    activeCount: 0,
  });
  assert.equal(missing, "missing_config");
  assert.equal(failed, "error");
  assert.equal(empty, "empty");
  assert.equal(new Set([missing, failed, empty]).size, 3);
  assert.match(BOARD_STATE_COPY.missing_config.title, /setting is missing/i);
  assert.match(BOARD_STATE_COPY.error.title, /Supabase failed/i);
  assert.match(BOARD_STATE_COPY.empty.title, /No loans/i);
});

test("quiet boundary: 7 days is quiet, 6 days is not", () => {
  const now = new Date("2026-11-10T12:00:00Z");
  assert.equal(isQuiet(null, now), true);
  assert.equal(isQuiet("2026-11-03T12:00:00Z", now), true);
  assert.equal(isQuiet("2026-11-04T12:00:01Z", now), false);
});

test("quiet and chasing lists never share a loan, and total excludes settled", () => {
  const now = new Date("2026-11-10T12:00:00Z");
  const quietNew = loan({ id: 1, last_contact_at: null });
  const quietOld = loan({
    id: 2,
    last_contact_at: "2026-11-01T12:00:00Z",
  });
  const fresh = loan({
    id: 3,
    amount_owed: 500,
    last_contact_at: "2026-11-09T12:00:00Z",
  });
  const settled = loan({
    id: 4,
    amount_owed: 9000,
    settled_at: "2026-11-08T12:00:00Z",
  });
  const split = splitBoard([quietNew, quietOld, fresh, settled], now);
  assert.deepEqual(
    split.quiet.map((row) => row.id),
    [1, 2],
  );
  assert.deepEqual(
    split.chasing.map((row) => row.id),
    [3],
  );
  assert.equal(split.totalOutstanding, 2500);
  assert.equal(
    split.quiet.some((row) => split.chasing.some((other) => other.id === row.id)),
    false,
  );
});

test("outcomes move the loan to its next stage", () => {
  assert.equal(nextStage("no_answer"), "contacted");
  assert.equal(nextStage("spoke"), "contacted");
  assert.equal(nextStage("promise"), "promised");
  assert.equal(nextStage("settled"), "settled");
});

test("bad outcome input is rejected with a readable reason", () => {
  const now = new Date("2026-11-10T12:00:00Z");
  assert.match(
    validateOutcome({ caller: "", outcome: "spoke", note: "x", promisedDate: "" }, now) ?? "",
    /Choose who/i,
  );
  assert.match(
    validateOutcome({ caller: "Aisha", outcome: "spoke", note: "  ", promisedDate: "" }, now) ?? "",
    /short note/i,
  );
  assert.match(
    validateOutcome({ caller: "Aisha", outcome: "promise", note: "Will pay", promisedDate: "" }, now) ?? "",
    /date/i,
  );
  assert.match(
    validateOutcome(
      { caller: "Aisha", outcome: "promise", note: "Will pay", promisedDate: "2026-01-01" },
      now,
    ) ?? "",
    /past/i,
  );
  assert.equal(
    validateOutcome(
      { caller: "Aisha", outcome: "promise", note: "Will pay", promisedDate: "2026-11-20" },
      now,
    ),
    null,
  );
});
