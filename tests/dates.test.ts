import assert from "node:assert/strict";
import test from "node:test";
import {
  addMonthsClamped,
  eachDate,
  horizonEnd,
  isISODate,
  validateRange,
} from "../lib/dates.ts";

const TODAY = "2026-11-27";

test("rejects a missing or malformed date", () => {
  assert.equal(isISODate("2026-02-30"), false);
  assert.equal(isISODate("27-11-2026"), false);
  assert.equal(validateRange("", "2026-12-01", TODAY).ok, false);
  assert.equal(validateRange("2026-12-01", "", TODAY).ok, false);
});

test("rejects a past start date", () => {
  const result = validateRange("2026-11-20", "2026-11-25", TODAY);
  assert.equal(result.ok, false);
  assert.equal(result.ok === false && result.field, "start");
});

test("allows today and tomorrow", () => {
  assert.equal(validateRange(TODAY, TODAY, TODAY).ok, true);
  assert.equal(validateRange("2026-11-28", "2026-11-30", TODAY).ok, true);
});

test("allows a single-day trip", () => {
  assert.equal(validateRange("2026-12-10", "2026-12-10", TODAY).ok, true);
});

test("rejects an end before the start", () => {
  const result = validateRange("2026-12-10", "2026-12-09", TODAY);
  assert.equal(result.ok, false);
  assert.equal(result.ok === false && result.field, "end");
});

test("allows exactly one calendar month and rejects a day more", () => {
  assert.equal(validateRange("2026-12-10", "2027-01-10", TODAY).ok, true);
  assert.equal(validateRange("2026-12-10", "2027-01-11", TODAY).ok, false);
});

test("clamps a calendar month at month end", () => {
  assert.equal(addMonthsClamped("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonthsClamped("2028-01-31", 1), "2028-02-29");
  assert.equal(addMonthsClamped("2026-12-31", 1), "2027-01-31");
});

test("the horizon ends at 31 Dec of the year after next", () => {
  assert.equal(horizonEnd(TODAY), "2028-12-31");
  assert.equal(validateRange("2028-12-01", "2028-12-31", TODAY).ok, true);
  assert.equal(validateRange("2028-12-01", "2029-01-01", TODAY).ok, false);
});

test("eachDate counts inclusively", () => {
  assert.deepEqual(eachDate("2026-12-10", "2026-12-12"), [
    "2026-12-10",
    "2026-12-11",
    "2026-12-12",
  ]);
  assert.equal(eachDate("2026-12-10", "2026-12-10").length, 1);
});
