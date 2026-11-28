import { eachDate } from "./dates.ts";
import {
  type Band,
  type Day,
  type DayWeather,
  type GenerateInput,
  type Plan,
} from "./plan.ts";

const AREAS = [
  "Old Town",
  "Riverside",
  "Central Market",
  "Station Quarter",
  "Museum District",
  "Garden Quarter",
  "Harbour Side",
];

const HOTELS = [
  "The Lantern House",
  "Casa Verde",
  "Hotel Marisol",
  "The Quiet Corner",
  "North Gate Inn",
  "Terrace Nine",
  "The Courtyard",
  "Rua Azul Rooms",
];

const MORNINGS = [
  "a slow breakfast at a neighbourhood café",
  "coffee and pastries near the market",
  "breakfast at the guesthouse",
  "a bakery stop on the way into town",
];

const LUNCHES = [
  "a casual lunch in the old quarter",
  "market food and a cold drink",
  "a long lunch away from the main square",
  "a small place recommended by locals",
];

const EVENINGS = [
  "dinner somewhere quiet near the water",
  "an early dinner close to the hotel",
  "a relaxed meal in the museum district",
  "street food and a walk back",
];

const WALKS = [
  "a walking loop through the old streets",
  "the city museum and its garden",
  "a morning at the covered market",
  "the riverside path and a viewpoint",
  "a slow afternoon in the garden quarter",
  "the station quarter's food stalls",
];

const TRAVEL = [
  "20–30 min between stops on foot or by metro",
  "15–25 min between stops; one short taxi ride",
  "25–40 min between stops by tram",
  "10–20 min between stops, mostly walking",
];

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 31 + text.charCodeAt(i)) >>> 0;
  }
  return h;
}

function pick<T>(list: T[], seed: string, offset = 0): T {
  return list[(hash(seed) + offset) % list.length];
}

function bandFor(cost: number): Band {
  if (cost < 105) return "budget";
  if (cost < 135) return "mid";
  return "premium";
}

export function demoPlan(
  input: GenerateInput,
  weather: Map<string, DayWeather>,
): Plan {
  const dates = eachDate(input.start, input.end);
  const preference = input.preference?.trim();

  const days: Day[] = dates.map((date, index) => {
    const seed = `${input.place.name}|${date}|${index}`;
    const base = 85 + (hash(seed) % 70);
    const costUSD = base + (preference ? 10 : 0);
    const w = weather.get(date) ?? null;

    return {
      date,
      weather: w,
      hotel: {
        name: pick(HOTELS, seed),
        area: pick(AREAS, seed, 3),
        band: bandFor(costUSD),
      },
      meals: [
        pick(MORNINGS, seed, 1),
        index % 2 === 0 ? pick(LUNCHES, seed, 2) : pick(EVENINGS, seed, 2),
      ],
      travelTime: pick(TRAVEL, seed, 4),
      costUSD,
      sightseeing: `${pick(WALKS, seed, 5)} in ${input.place.name}. ${
        preference
          ? `Kept close to your note: ${preference}.`
          : "Left loose enough to change on the day."
      }`,
    };
  });

  return {
    summary: `A ${days.length}-day plan for ${input.place.name}${
      preference ? `, shaped around “${preference}”` : ""
    }. Every cost is an estimate, every place is a suggestion, and nothing is booked.`,
    days,
  };
}
