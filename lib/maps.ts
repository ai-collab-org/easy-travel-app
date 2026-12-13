import type { Plan, RoutePoint } from "./plan.ts";

const GOOGLE_MAX_INTERMEDIATE_WAYPOINTS = 3;
const GOOGLE_MAX_POINTS_PER_LEG = GOOGLE_MAX_INTERMEDIATE_WAYPOINTS + 2;

function googleCoordinate(point: RoutePoint): string {
  return `${point.lat},${point.lon}`;
}

export function googleMapsDirectionsUrls(
  routePoints: readonly RoutePoint[],
): string[] {
  if (routePoints.length < 2) return [];

  const urls: string[] = [];
  let startIndex = 0;
  while (startIndex < routePoints.length - 1) {
    const endIndex = Math.min(
      startIndex + GOOGLE_MAX_POINTS_PER_LEG - 1,
      routePoints.length - 1,
    );
    const points = routePoints.slice(startIndex, endIndex + 1);
    const params = new URLSearchParams({
      api: "1",
      origin: googleCoordinate(points[0]),
      destination: googleCoordinate(points[points.length - 1]),
      travelmode: "driving",
    });
    const waypoints = points.slice(1, -1).map(googleCoordinate);
    if (waypoints.length) params.set("waypoints", waypoints.join("|"));
    urls.push(`https://www.google.com/maps/dir/?${params.toString()}`);
    startIndex = endIndex;
  }
  return urls;
}

function xmlEscape(value: string): string {
  return value.replace(/[<>&'"]/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "'":
        return "&apos;";
      case '"':
        return "&quot;";
      default:
        return character;
    }
  });
}

function kmlCoordinate(lon: number, lat: number): string {
  return `${lon.toFixed(6)},${lat.toFixed(6)},0`;
}

export function hasMyMapsRoutes(plan: Plan): boolean {
  return plan.days.some(
    (day) =>
      day.routeStatus === "ready" && (day.routePoints?.length ?? 0) >= 2,
  );
}

export function buildMyMapsKml(
  plan: Plan,
  placeName: string,
): string | null {
  const days = plan.days.flatMap((day, index) => {
    if (day.routeStatus !== "ready" || (day.routePoints?.length ?? 0) < 2) {
      return [];
    }
    return [{ day, number: index + 1 }];
  });
  if (!days.length) return null;

  const folders = days
    .map(({ day, number }) => {
      const points = (day.routePoints ?? [])
        .map(
          (point) => `<Placemark>
  <name>${xmlEscape(point.name)}</name>
  <description>${xmlEscape(point.kind)}</description>
  <Point><coordinates>${kmlCoordinate(point.lon, point.lat)}</coordinates></Point>
</Placemark>`,
        )
        .join("\n");
      const geometry = (day.routeGeometry ?? []).map(([lon, lat]) =>
        kmlCoordinate(lon, lat),
      );
      const route =
        geometry.length >= 2
          ? `<Placemark>
  <name>Day ${number} road route</name>
  <LineString><tessellate>1</tessellate><coordinates>${geometry.join(" ")}</coordinates></LineString>
</Placemark>`
          : "";

      return `<Folder>
  <name>Day ${number} · ${xmlEscape(day.date)}</name>
  ${points}
  ${route}
</Folder>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
  <name>Travio routes · ${xmlEscape(placeName)}</name>
  ${folders}
</Document>
</kml>`;
}

export function myMapsKmlFilename(placeName: string): string {
  const slug =
    placeName
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "trip";
  return `travio-${slug}-routes.kml`;
}
