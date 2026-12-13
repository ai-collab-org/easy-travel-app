import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMyMapsKml,
  googleMapsDirectionsUrls,
  hasMyMapsRoutes,
  myMapsKmlFilename,
} from "../lib/maps.ts";
import { PlanSchema, type RoutePoint } from "../lib/plan.ts";

function routePoint(
  name: string,
  lat: number,
  lon: number,
  kind: RoutePoint["kind"] = "attraction",
): RoutePoint {
  return { name, lat, lon, kind };
}

function routeDay(
  date: string,
  routePoints: RoutePoint[],
  routeGeometry?: [number, number][],
  routeStatus: "ready" | "unavailable" = "ready",
) {
  return {
    date,
    weather: null,
    meals: ["Lunch"],
    travelTime: "Local travel",
    cost: 25,
    sightseeing: "Visit the old town.",
    routeStatus,
    routePoints,
    routeGeometry,
  };
}

test("Google Maps directions link uses ordered points and encoded coordinates", () => {
  const points = [
    routePoint("Origin", 38.7223, -9.1393, "origin"),
    routePoint("Cafe & Art", 38.71, -9.14, "restaurant"),
    routePoint("Hotel", 38.7, -9.15, "hotel"),
  ];
  const urls = googleMapsDirectionsUrls(points);
  assert.equal(urls.length, 1);
  const url = new URL(urls[0]);
  assert.equal(url.origin, "https://www.google.com");
  assert.equal(url.pathname, "/maps/dir/");
  assert.equal(url.searchParams.get("api"), "1");
  assert.equal(url.searchParams.get("travelmode"), "driving");
  assert.equal(url.searchParams.get("origin"), "38.7223,-9.1393");
  assert.equal(url.searchParams.get("destination"), "38.7,-9.15");
  assert.equal(url.searchParams.get("waypoints"), "38.71,-9.14");
});

test("Google Maps routes over the mobile waypoint cap are split without losing order", () => {
  const points = Array.from({ length: 10 }, (_, index) =>
    routePoint(`Stop ${index}`, index, index + 1),
  );
  const urls = googleMapsDirectionsUrls(points);
  assert.equal(urls.length, 3);

  const segments = urls.map((value) => {
    const url = new URL(value);
    const waypoints = url.searchParams.get("waypoints");
    const leg = [
      url.searchParams.get("origin") ?? "",
      ...(waypoints ? waypoints.split("|") : []),
      url.searchParams.get("destination") ?? "",
    ];
    assert.ok(leg.length <= 5);
    return leg;
  });
  const combined = segments.flatMap((leg, index) =>
    index === 0 ? leg : leg.slice(1),
  );
  assert.deepEqual(
    combined,
    points.map((point) => `${point.lat},${point.lon}`),
  );
});

test("My Maps KML retains route geometry, points, and escaped names for ready days only", () => {
  const plan = PlanSchema.parse({
    summary: "A short Lisbon trip.",
    days: [
      routeDay(
        "2027-01-10",
        [
          routePoint("Origin", 38.72, -9.14, "origin"),
          routePoint("Cafe & <Gallery>", 38.71, -9.15, "restaurant"),
          routePoint("Hotel", 38.7, -9.16, "hotel"),
        ],
        [
          [-9.14, 38.72],
          [-9.15, 38.71],
          [-9.16, 38.7],
        ],
      ),
      routeDay(
        "2027-01-11",
        [routePoint("Do not export", 38.7, -9.16)],
        undefined,
        "unavailable",
      ),
    ],
  });

  assert.deepEqual(plan.days[0].routeGeometry, [
    [-9.14, 38.72],
    [-9.15, 38.71],
    [-9.16, 38.7],
  ]);
  assert.equal(hasMyMapsRoutes(plan), true);
  const kml = buildMyMapsKml(plan, "Lisbon & Porto <test>");
  assert.ok(kml);
  assert.match(kml, /Travio routes · Lisbon &amp; Porto &lt;test&gt;/);
  assert.match(kml, /Cafe &amp; &lt;Gallery&gt;/);
  assert.match(
    kml,
    /-9\.140000,38\.720000,0 -9\.150000,38\.710000,0 -9\.160000,38\.700000,0/,
  );
  assert.doesNotMatch(kml, /Do not export|Day 2 road route/);
});

test("My Maps KML includes point placemarks without inventing route geometry", () => {
  const plan = PlanSchema.parse({
    summary: "A short trip.",
    days: [routeDay("2027-01-10", [routePoint("Origin", 1, 2), routePoint("Hotel", 3, 4)])],
  });
  const kml = buildMyMapsKml(plan, "Trip");
  assert.ok(kml);
  assert.match(kml, /<name>Origin<\/name>/);
  assert.match(kml, /<coordinates>2\.000000,1\.000000,0<\/coordinates>/);
  assert.doesNotMatch(kml, /<LineString>/);
});

test("My Maps export is unavailable when no route is ready", () => {
  const plan = PlanSchema.parse({
    summary: "A trip without route data.",
    days: [
      routeDay(
        "2027-01-10",
        [routePoint("Origin", 1, 2)],
        undefined,
        "unavailable",
      ),
    ],
  });
  assert.equal(hasMyMapsRoutes(plan), false);
  assert.equal(buildMyMapsKml(plan, "Trip"), null);
});

test("My Maps filename is safe and readable", () => {
  assert.equal(myMapsKmlFilename("São Paulo & Rio"), "travio-sao-paulo-rio-routes.kml");
  assert.equal(myMapsKmlFilename("東京"), "travio-trip-routes.kml");
});
