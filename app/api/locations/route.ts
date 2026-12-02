import { NextResponse } from "next/server";
import { searchPlacesOpenMeteo } from "@/lib/geo";
import { searchNuiteePlaces } from "@/lib/nuitee";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });

  try {
    const places = await searchNuiteePlaces(q);
    if (places.length > 0) {
      return NextResponse.json({
        results: places.map((place) => ({
          placeId: place.placeId,
          name: place.name,
          address: place.address,
          country: null,
          admin1: null,
          lat: null,
          lon: null,
          timezone: null,
          source: "nuitee",
        })),
      });
    }
  } catch {
    // Fall through to the geocoder so the form still works.
  }

  const geo = await searchPlacesOpenMeteo(q);
  return NextResponse.json({
    results: geo.map((place) => ({
      placeId: "",
      name: place.name,
      address: [place.admin1, place.country].filter(Boolean).join(", "),
      country: place.country,
      admin1: place.admin1,
      lat: place.lat,
      lon: place.lon,
      timezone: place.timezone,
      source: "geocode",
    })),
  });
}
