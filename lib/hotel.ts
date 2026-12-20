import { z } from "zod";
import type { Purpose } from "./options.ts";
import { CURRENCY_VALUES, isCurrency, type Currency } from "./money.ts";

export const PHOTO_HOST = "static.cupid.travel";

function isPrivateHost(host: string): boolean {
  if (!host.includes(".")) return true;
  if (host === "localhost" || host.endsWith(".local")) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true;
  if (host.startsWith("[") || host.includes(":")) return true;
  return false;
}

export function isAllowedPhotoUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    return !isPrivateHost(url.hostname);
  } catch {
    return false;
  }
}

export const TaxLineSchema = z.object({
  description: z.string().default("Tax or fee"),
  included: z.boolean().default(false),
  amount: z.number().nullable().default(null),
  currency: z.string().default("USD"),
});

export const HotelOfferSchema = z.object({
  offerId: z.string().min(1),
  hotelId: z.string().min(1),
  name: z.string().min(1),
  address: z.string().default(""),
  lat: z.number().nullable().optional(),
  lon: z.number().nullable().optional(),
  stars: z.number().nullable().default(null),
  rating: z.number().nullable().default(null),
  photoUrl: z.string().nullable().default(null),
  roomName: z.string().default("Room"),
  roomId: z.string().nullable().default(null),
  mappedRoomIds: z.array(z.string()).default([]),
  total: z.number().positive(),
  perNight: z.number().positive(),
  nights: z.number().int().positive(),
  currency: z.enum(CURRENCY_VALUES),
  taxes: z.array(TaxLineSchema).default([]),
  searchedAt: z.string().min(1),
  place: z.string().nullable().optional(),
});

export type HotelOffer = z.infer<typeof HotelOfferSchema>;
export type TaxLine = z.infer<typeof TaxLineSchema>;

export const HotelSnapshotSchema = HotelOfferSchema.extend({
  searchTotal: z.number().positive().optional(),
  prebookId: z.string().nullable().default(null),
  prebookTotal: z.number().nullable().default(null),
  priceDifferencePercent: z.number().nullable().default(null),
  verifiedAt: z.string().nullable().default(null),
  guestSummary: z.string().default(""),
});

export type HotelSnapshot = z.infer<typeof HotelSnapshotSchema>;

export function rankOffers(
  offers: HotelOffer[],
  purpose: Purpose,
): HotelOffer[] {
  return [...offers].sort((a, b) => {
    if (purpose === "work") {
      const starsDiff = (b.stars ?? 0) - (a.stars ?? 0);
      if (starsDiff !== 0) return starsDiff;
    }
    const ratingDiff = (b.rating ?? 0) - (a.rating ?? 0);
    if (Math.abs(ratingDiff) > 0.05) return ratingDiff;
    return a.total - b.total;
  });
}

type RawTax = {
  description?: unknown;
  included?: unknown;
  amount?: unknown;
  currency?: unknown;
};

type RawRate = {
  name?: unknown;
  retailRate?: { total?: { amount?: unknown; currency?: unknown }[]; taxesAndFees?: RawTax[] };
  mappedRoomId?: unknown;
};

type RawRoomType = {
  offerId?: unknown;
  offerRetailRate?: { amount?: unknown; currency?: unknown };
  rates?: RawRate[];
};

type RawHotelRate = { hotelId?: unknown; roomTypes?: RawRoomType[] };

type RawContent = {
  id?: unknown;
  name?: unknown;
  address?: unknown;
  stars?: unknown;
  rating?: unknown;
  main_photo?: unknown;
};

function amount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function taxesFrom(rate: RawRate | undefined): TaxLine[] {
  const raw = rate?.retailRate?.taxesAndFees;
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: TaxLine[] = [];
  for (const tax of raw.slice(0, 6)) {
    const amount = typeof tax.amount === "number" ? tax.amount : null;
    const description =
      typeof tax.description === "string" && tax.description.trim()
        ? tax.description.trim()
        : "Tax or fee";
    const currency =
      typeof tax.currency === "string" ? tax.currency.toUpperCase() : "USD";
    const key = `${description}|${amount}|${currency}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      description,
      included: tax.included === true,
      amount,
      currency,
    });
  }
  return out;
}

export function normaliseRates(
  payload: unknown,
  content: RawContent[],
  nights: number,
  searchedAt: string,
): HotelOffer[] {
  const data = (payload as { data?: unknown })?.data;
  if (!Array.isArray(data)) return [];
  const byId = new Map<string, RawContent>();
  for (const item of content) {
    if (item && typeof item.id === "string") byId.set(item.id, item);
  }

  const offers: HotelOffer[] = [];
  for (const rawHotel of data as RawHotelRate[]) {
    const hotelId =
      typeof rawHotel?.hotelId === "string" ? rawHotel.hotelId : "";
    const hotel = byId.get(hotelId);
    const roomTypes = Array.isArray(rawHotel?.roomTypes)
      ? rawHotel.roomTypes
      : [];
    if (!hotelId || !hotel || roomTypes.length === 0) continue;

    let best: { roomType: RawRoomType; total: number; currency: string } | null =
      null;
    for (const roomType of roomTypes) {
      const rawCurrency =
        typeof roomType.offerRetailRate?.currency === "string"
          ? roomType.offerRetailRate.currency.toUpperCase()
          : typeof roomType.rates?.[0]?.retailRate?.total?.[0]?.currency === "string"
            ? (
                roomType.rates[0].retailRate.total[0].currency as string
              ).toUpperCase()
            : "";
      if (!isCurrency(rawCurrency)) continue;
      const value =
        amount(roomType.offerRetailRate?.amount) ??
        (Array.isArray(roomType.rates)
          ? roomType.rates.reduce((sum, rate) => {
              const first = rate.retailRate?.total?.[0];
              return sum + (amount(first?.amount) ?? 0);
            }, 0)
          : 0);
      if (value <= 0) continue;
      if (!best || value < best.total) {
        best = { roomType, total: value, currency: rawCurrency };
      }
    }
    if (!best) continue;

    const rates = Array.isArray(best.roomType.rates) ? best.roomType.rates : [];
    const firstRate = rates[0];
    const mappedRoomIds = Array.from(
      new Set(
        rates
          .map((rate) =>
            typeof rate.mappedRoomId === "string" ||
            typeof rate.mappedRoomId === "number"
              ? String(rate.mappedRoomId)
              : "",
          )
          .filter(Boolean),
      ),
    );
    const roomName =
      typeof firstRate?.name === "string" && firstRate.name.trim()
        ? firstRate.name.trim()
        : "Room";
    const name =
      typeof hotel.name === "string" && hotel.name.trim()
        ? hotel.name.trim()
        : "";
    if (!name) continue;
    const photo =
      typeof hotel.main_photo === "string" &&
      isAllowedPhotoUrl(hotel.main_photo)
        ? hotel.main_photo
        : null;

    offers.push({
      offerId: String(best.roomType.offerId ?? ""),
      hotelId,
      name,
      address: typeof hotel.address === "string" ? hotel.address : "",
      stars:
        typeof hotel.stars === "number" && Number.isFinite(hotel.stars)
          ? hotel.stars
          : null,
      rating:
        typeof hotel.rating === "number" && Number.isFinite(hotel.rating)
          ? hotel.rating
          : null,
      photoUrl: photo,
      roomName,
      roomId: mappedRoomIds[0] ?? null,
      mappedRoomIds,
      total: Math.round(best.total * 100) / 100,
      perNight:
        Math.round((best.total / Math.max(nights, 1)) * 100) / 100,
      nights,
      currency: best.currency as Currency,
      taxes: taxesFrom(firstRate),
      searchedAt,
    });
  }

  return offers.filter((offer) => offer.offerId.length > 0);
}

export function publicHotelFacts(hotel: HotelSnapshot): {
  name: string;
  address: string;
  stars: number | null;
  rating: number | null;
  roomName: string;
  total: number;
  perNight: number;
  nights: number;
  currency: Currency;
  taxes: TaxLine[];
  searchedAt: string;
  verifiedAt: string | null;
  prebookTotal: number | null;
} {
  return {
    name: hotel.name,
    address: hotel.address,
    stars: hotel.stars,
    rating: hotel.rating,
    roomName: hotel.roomName,
    total: hotel.total,
    perNight: hotel.perNight,
    nights: hotel.nights,
    currency: hotel.currency,
    taxes: hotel.taxes,
    searchedAt: hotel.searchedAt,
    verifiedAt: hotel.verifiedAt,
    prebookTotal: hotel.prebookTotal,
  };
}

export type BudgetRange = {
  min: number | null;
  max: number | null;
};

export function hasBudget(range: BudgetRange): boolean {
  return range.min !== null || range.max !== null;
}

export function inBudget(offer: HotelOffer, range: BudgetRange): boolean {
  if (range.min !== null && offer.perNight < range.min) return false;
  if (range.max !== null && offer.perNight > range.max) return false;
  return true;
}

export function recommendOffer(offers: HotelOffer[]): HotelOffer | null {
  if (offers.length === 0) return null;
  const rated = offers.filter(
    (offer) => typeof offer.rating === "number" && offer.rating > 0,
  );
  if (rated.length === 0) {
    return [...offers].sort((a, b) => a.total - b.total)[0] ?? null;
  }
  return [...rated].sort((a, b) => {
    const scoreA = (a.rating as number) / Math.max(a.perNight, 1);
    const scoreB = (b.rating as number) / Math.max(b.perNight, 1);
    if (Math.abs(scoreB - scoreA) > 0.000001) return scoreB - scoreA;
    const ratingDiff = (b.rating as number) - (a.rating as number);
    if (Math.abs(ratingDiff) > 0.05) return ratingDiff;
    return a.total - b.total;
  })[0] ?? null;
}

export function nearestOffers(
  offers: HotelOffer[],
  range: BudgetRange,
  limit = 3,
): HotelOffer[] {
  const distance = (offer: HotelOffer): number => {
    if (range.min !== null && offer.perNight < range.min) {
      return range.min - offer.perNight;
    }
    if (range.max !== null && offer.perNight > range.max) {
      return offer.perNight - range.max;
    }
    return 0;
  };
  return [...offers]
    .sort((a, b) => {
      const d = distance(a) - distance(b);
      if (Math.abs(d) > 0.000001) return d;
      return a.perNight - b.perNight;
    })
    .slice(0, limit);
}

export type HotelRef = {
  offerId?: string | null;
  hotelId?: string | null;
  place?: string | null;
};

export type HotelDayRef = {
  date: string;
  hotelId?: string | null;
};

export type HotelPlaceGroup = {
  place: string;
  offers: HotelOffer[];
  days: number[];
};

export function daysForHotel(days: HotelDayRef[], item: HotelRef): number[] {
  const ids = [item.offerId, item.hotelId].filter(
    (value): value is string => typeof value === "string" && value.length > 0,
  );
  if (ids.length === 0) return [];
  const out: number[] = [];
  days.forEach((day, index) => {
    if (day.hotelId && ids.includes(day.hotelId)) out.push(index + 1);
  });
  return out;
}

export function dayRangeLabel(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 0) return "";
  if (sorted.length === 1) return `Day ${sorted[0]}`;
  const contiguous =
    sorted.length === sorted[sorted.length - 1] - sorted[0] + 1;
  if (contiguous) return `Days ${sorted[0]}–${sorted[sorted.length - 1]}`;
  return `Days ${sorted.join(", ")}`;
}

export function groupOffersByPlace(
  offers: HotelOffer[],
  days: HotelDayRef[],
  selected: HotelRef[],
  destination: string,
): HotelPlaceGroup[] {
  const placeByKey = new Map<string, string>();
  for (const item of [...selected, ...offers]) {
    const place = typeof item.place === "string" ? item.place.trim() : "";
    if (!place) continue;
    if (item.offerId) placeByKey.set(item.offerId, place);
    if (item.hotelId) placeByKey.set(item.hotelId, place);
  }

  const destinationName = destination.trim();
  const placeFor = (item: HotelRef): string => {
    const own = typeof item.place === "string" ? item.place.trim() : "";
    if (own) return own;
    return (
      (item.offerId && placeByKey.get(item.offerId)) ||
      (item.hotelId && placeByKey.get(item.hotelId)) ||
      destinationName
    );
  };
  for (const item of offers) {
    const place = placeFor(item);
    if (item.offerId && !placeByKey.has(item.offerId)) {
      placeByKey.set(item.offerId, place);
    }
    if (item.hotelId && !placeByKey.has(item.hotelId)) {
      placeByKey.set(item.hotelId, place);
    }
  }

  const groups = new Map<string, HotelPlaceGroup>();
  for (const offer of offers) {
    const place = placeFor(offer);
    const group = groups.get(place) ?? { place, offers: [], days: [] };
    group.offers.push(offer);
    groups.set(place, group);
  }
  days.forEach((day, index) => {
    const ref = day.hotelId?.trim();
    if (!ref) return;
    const place = placeByKey.get(ref);
    if (!place) return;
    const group = groups.get(place);
    if (group) group.days.push(index + 1);
  });

  const rank = (group: HotelPlaceGroup): number =>
    group.place === destinationName ? 0 : group.days.length > 0 ? 1 : 2;
  return [...groups.values()].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    const dayA = a.days[0] ?? Number.MAX_SAFE_INTEGER;
    const dayB = b.days[0] ?? Number.MAX_SAFE_INTEGER;
    if (dayA !== dayB) return dayA - dayB;
    return a.place.localeCompare(b.place);
  });
}

export type Booking = {
  id: string;
  plan_id?: string;
  prebook_id?: string;
  booking_id: string | null;
  status: string;
  hotel_name: string | null;
  checkin: string | null;
  checkout: string | null;
  currency: string | null;
  price: number | null;
  created_at?: string;
};
