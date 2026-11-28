import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type GeoResult = {
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
};

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });

  const params = new URLSearchParams({
    name: q,
    count: "8",
    language: "en",
    format: "json",
  });

  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" },
    );
    if (!res.ok) return NextResponse.json({ results: [] });
    const json = (await res.json()) as { results?: GeoResult[] };
    const results = (json.results ?? [])
      .filter((r) => typeof r.latitude === "number")
      .map((r) => ({
        name: r.name,
        country: r.country ?? null,
        admin1: r.admin1 ?? null,
        lat: r.latitude,
        lon: r.longitude,
        timezone: r.timezone ?? null,
      }));
    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [] });
  }
}
