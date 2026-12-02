export type GeoPlace = {
  name: string;
  country: string | null;
  admin1: string | null;
  lat: number;
  lon: number;
  timezone: string | null;
};

type RawGeo = {
  name?: string;
  country?: string;
  admin1?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
};

function mapGeocode(json: { results?: RawGeo[] }): GeoPlace[] {
  return (json.results ?? [])
    .filter((r) => typeof r.latitude === "number" && typeof r.longitude === "number")
    .map((r) => ({
      name: r.name ?? "",
      country: r.country ?? null,
      admin1: r.admin1 ?? null,
      lat: r.latitude as number,
      lon: r.longitude as number,
      timezone: r.timezone ?? null,
    }));
}

export async function searchPlacesOpenMeteo(q: string): Promise<GeoPlace[]> {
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
    if (!res.ok) return [];
    return mapGeocode((await res.json()) as { results?: RawGeo[] });
  } catch {
    return [];
  }
}

export async function geocodePlace(
  name: string,
  address?: string,
): Promise<GeoPlace | null> {
  const queries = [address ? `${name}, ${address}` : "", name].filter(
    (value, i, arr) => value.trim().length > 0 && arr.indexOf(value) === i,
  );
  for (const query of queries) {
    const results = await searchPlacesOpenMeteo(query);
    if (results.length > 0) return results[0];
  }
  return null;
}
