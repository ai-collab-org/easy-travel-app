import { addDays } from "./dates.ts";
import type { DayWeather } from "./plan.ts";

export const FORECAST_DAYS = 16;

export function forecastWindowEnd(today: string): string {
  return addDays(today, FORECAST_DAYS - 1);
}

export async function fetchWeather(
  lat: number,
  lon: number,
  start: string,
  end: string,
  today: string,
): Promise<Map<string, DayWeather>> {
  const out = new Map<string, DayWeather>();
  const from = start > today ? start : today;
  const to = end < forecastWindowEnd(today) ? end : forecastWindowEnd(today);
  if (from > to) return out;

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    start_date: from,
    end_date: to,
  });

  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?${params.toString()}`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" },
    );
    if (!res.ok) return out;
    const json = (await res.json()) as {
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: (number | null)[];
      };
    };
    const daily = json.daily;
    if (!daily?.time) return out;
    daily.time.forEach((date, i) => {
      const tmax = daily.temperature_2m_max?.[i];
      const tmin = daily.temperature_2m_min?.[i];
      const code = daily.weather_code?.[i];
      if (typeof tmax !== "number" || typeof tmin !== "number") return;
      out.set(date, {
        tmax,
        tmin,
        code: typeof code === "number" ? code : 0,
        precip: daily.precipitation_probability_max?.[i] ?? null,
      });
    });
  } catch {
    // A weather failure is a labelled gap, never an error (Q7).
  }
  return out;
}
