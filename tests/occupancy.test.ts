import assert from "node:assert/strict";
import test from "node:test";
import {
  nightsFor,
  splitOccupancies,
  CreatePlanInputSchema,
} from "../lib/input.ts";

const startLocation = {
  name: "Lisbon",
  address: "Lisbon, Portugal",
  lat: 38.7223,
  lon: -9.1393,
  isAirport: false,
};

test("splits adults evenly and assigns every child an age", () => {
  const result = splitOccupancies(4, [8, 12], 2);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.occupancies, [
    { adults: 2, children: [8] },
    { adults: 2, children: [12] },
  ]);
  assert.equal(result.summary[0], "Room 1: 2 adults + 1 child (8)");
});

test("keeps children in rooms and rounds adults up", () => {
  const result = splitOccupancies(3, [5, 6, 7], 2);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.occupancies, [
    { adults: 2, children: [5, 7] },
    { adults: 1, children: [6] },
  ]);
});

test("refuses a room with no adult", () => {
  const result = splitOccupancies(1, [4], 2);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.message, /at least one adult/);
});

test("refuses more than 9 guests", () => {
  assert.equal(splitOccupancies(2, [1, 2, 3, 4, 5, 6, 7, 8], 2).ok, false);
});

test("refuses a child age outside 0-17", () => {
  assert.equal(splitOccupancies(2, [18], 1).ok, false);
  assert.equal(splitOccupancies(2, [-1], 1).ok, false);
});

test("refuses more than 5 rooms", () => {
  assert.equal(splitOccupancies(5, [], 6).ok, false);
});

test("nights are inclusive of the end date", () => {
  assert.equal(nightsFor("2026-12-01", "2026-12-10"), 10);
  assert.equal(nightsFor("2026-12-01", "2026-12-01"), 1);
});

test("input accepts a selected route origin without destination coordinates", () => {
  const parsed = CreatePlanInputSchema.safeParse({
    place: { placeId: "ChIJ_x", name: "Lisbon" },
    start: "2027-01-10",
    end: "2027-01-12",
    startLocation,
    adults: 2,
    childrenAges: [8],
    rooms: 1,
    purpose: "leisure",
    interests: ["food", "history"],
    pace: "balanced",
    nationality: "IN",
    currency: "INR",
  });
  assert.equal(parsed.success, true);
});

test("input refuses an unknown interest and a bad nationality", () => {
  const base = {
    place: { placeId: "x", name: "Lisbon" },
    start: "2027-01-10",
    end: "2027-01-12",
    startLocation,
    adults: 2,
    childrenAges: [],
    rooms: 1,
    purpose: "leisure",
    interests: ["food"],
    pace: "balanced",
    nationality: "IN",
    currency: "USD",
  };
  assert.equal(
    CreatePlanInputSchema.safeParse({ ...base, interests: ["golf"] }).success,
    false,
  );
  assert.equal(
    CreatePlanInputSchema.safeParse({ ...base, nationality: "india" }).success,
    false,
  );
});


test("budget range accepts blank, min-only, max-only and a valid pair", () => {
  const base = {
    place: { placeId: "x", name: "Lisbon" },
    start: "2027-01-10",
    end: "2027-01-12",
    startLocation,
    adults: 2,
    childrenAges: [],
    rooms: 1,
    purpose: "leisure",
    interests: ["food"],
    pace: "balanced",
    nationality: "IN",
    currency: "INR",
  };
  assert.equal(CreatePlanInputSchema.safeParse(base).success, true);
  assert.equal(
    CreatePlanInputSchema.safeParse({ ...base, budgetMin: 100 }).success,
    true,
  );
  assert.equal(
    CreatePlanInputSchema.safeParse({ ...base, budgetMax: 200 }).success,
    true,
  );
  assert.equal(
    CreatePlanInputSchema.safeParse({
      ...base,
      budgetMin: 100,
      budgetMax: 200,
    }).success,
    true,
  );
});

test("budget range refuses min above max and a zero maximum", () => {
  const base = {
    place: { placeId: "x", name: "Lisbon" },
    start: "2027-01-10",
    end: "2027-01-12",
    startLocation,
    adults: 2,
    childrenAges: [],
    rooms: 1,
    purpose: "leisure",
    interests: [],
    pace: "balanced",
    nationality: "IN",
    currency: "USD",
  };
  assert.equal(
    CreatePlanInputSchema.safeParse({
      ...base,
      budgetMin: 300,
      budgetMax: 200,
    }).success,
    false,
  );
  assert.equal(
    CreatePlanInputSchema.safeParse({ ...base, budgetMax: 0 }).success,
    false,
  );
  assert.equal(
    CreatePlanInputSchema.safeParse({ ...base, budgetMin: -1 }).success,
    false,
  );
});

test("route origin must be selected and fly-then-rent requires an airport", () => {
  const base = {
    place: { placeId: "x", name: "Lisbon" },
    start: "2027-01-10",
    end: "2027-01-12",
    startLocation,
    adults: 2,
    childrenAges: [],
    rooms: 1,
    purpose: "leisure",
    interests: [],
    pace: "balanced",
    nationality: "IN",
    currency: "USD",
  };
  assert.equal(
    CreatePlanInputSchema.safeParse({
      ...base,
      startLocation: "Lisbon",
    }).success,
    false,
  );
  assert.equal(
    CreatePlanInputSchema.safeParse({
      ...base,
      commuteMode: "fly_then_rent",
    }).success,
    false,
  );
  assert.equal(
    CreatePlanInputSchema.safeParse({
      ...base,
      commuteMode: "fly_then_rent",
      startLocation: { ...startLocation, isAirport: true },
    }).success,
    true,
  );
});
