import { addDays } from "./dates.ts";
import {
  isAllowedPhotoUrl,
  normaliseRates,
  rankOffers,
  type HotelOffer,
} from "./hotel.ts";
import type { Occupancy } from "./input.ts";
import { isCurrency, type Currency } from "./money.ts";
import type { Purpose } from "./options.ts";

export class HotelApiError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export type PlaceSuggestion = {
  placeId: string;
  name: string;
  address: string;
};

export type HotelPhoto = { url: string; hd: string; caption: string };

export type HotelPhotos = {
  hotelId: string;
  hotelPhotos: HotelPhoto[];
  rooms: Record<string, { roomName: string; photos: HotelPhoto[] }>;
};

export type PrebookResult = {
  total: number;
  currency: Currency;
  prebookId: string;
  priceDifferencePercent: number | null;
  verifiedAt: string;
};

function config(): { base: string; key: string } {
  const key = (process.env.HOTEL_API_KEY ?? "").trim();
  const base = (process.env.HOTEL_API_BASE_URL ?? "https://api.liteapi.travel/v3.0")
    .trim()
    .replace(/\/+$/, "");
  if (!key) throw new HotelApiError("Hotel API key is not configured.", 500);
  return { base, key };
}

export function hasHotelConfig(): boolean {
  return Boolean((process.env.HOTEL_API_KEY ?? "").trim());
}

async function request(
  path: string,
  init: { method?: string; body?: unknown; timeout?: number } = {},
): Promise<unknown> {
  const { base, key } = config();
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: init.method ?? "GET",
      headers: {
        "X-API-Key": key,
        ...(init.body ? { "content-type": "application/json" } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(init.timeout ?? 15000),
      cache: "no-store",
    });
  } catch {
    throw new HotelApiError("The hotel service did not respond.", 504);
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    throw new HotelApiError("The hotel service returned an unreadable reply.");
  }
  if (!res.ok) {
    const message = (json as { error?: { description?: string } })?.error
      ?.description;
    throw new HotelApiError(message ?? `Hotel service returned ${res.status}.`);
  }
  return json;
}

export async function searchNuiteePlaces(
  query: string,
): Promise<PlaceSuggestion[]> {
  const tryQuery = async (type?: string) => {
    const params = new URLSearchParams({ textQuery: query });
    if (type) params.set("type", type);
    return request(`/data/places?${params.toString()}`, { timeout: 8000 });
  };
  let json: unknown;
  try {
    json = await tryQuery("locality");
  } catch {
    json = await tryQuery();
  }
  const data = (json as { data?: unknown })?.data;
  if (!Array.isArray(data)) return [];
  const seen = new Set<string>();
  const out: PlaceSuggestion[] = [];
  for (const item of data as {
    placeId?: unknown;
    displayName?: unknown;
    formattedAddress?: unknown;
    types?: unknown;
  }[]) {
    if (typeof item.placeId !== "string" || typeof item.displayName !== "string") {
      continue;
    }
    if (seen.has(item.placeId)) continue;
    seen.add(item.placeId);
    out.push({
      placeId: item.placeId,
      name: item.displayName,
      address:
        typeof item.formattedAddress === "string" ? item.formattedAddress : "",
    });
    if (out.length >= 8) break;
  }
  return out;
}

type SearchParams = {
  placeId: string;
  start: string;
  end: string;
  occupancies: Occupancy[];
  nationality: string;
  purpose: Purpose;
  currency: Currency;
};

const offerCache = new Map<string, { at: number; offers: HotelOffer[] }>();
const OFFER_TTL_MS = 5 * 60 * 1000;

export async function searchHotelOffers(
  params: SearchParams,
): Promise<{ offers: HotelOffer[]; cached: boolean }> {
  const cacheKey = JSON.stringify(params);
  const hit = offerCache.get(cacheKey);
  if (hit && Date.now() - hit.at < OFFER_TTL_MS) {
    return { offers: hit.offers, cached: true };
  }

  const checkin = params.start;
  const checkout = addDays(params.end, 1);
  const json = await request("/hotels/rates", {
    method: "POST",
    timeout: 15000,
    body: {
      placeId: params.placeId,
      checkin,
      checkout,
      currency: params.currency,
      guestNationality: params.nationality,
      occupancies: params.occupancies,
      limit: 20,
      maxRatesPerHotel: 1,
      roomMapping: true,
      timeout: 12,
    },
  });

  const data = (json as { data?: { hotelId?: string }[] })?.data ?? [];
  const ids = Array.from(
    new Set(
      data
        .map((item) => (typeof item?.hotelId === "string" ? item.hotelId : ""))
        .filter(Boolean),
    ),
  );
  if (ids.length === 0) {
    offerCache.set(cacheKey, { at: Date.now(), offers: [] });
    return { offers: [], cached: false };
  }

  const content = await request(
    `/data/hotels?hotelIds=${encodeURIComponent(ids.join(","))}`,
    { timeout: 10000 },
  );
  const contentData = (content as { data?: unknown })?.data;
  const nights = Math.max(1, (new Date(`${checkout}T00:00:00Z`).getTime() -
    new Date(`${checkin}T00:00:00Z`).getTime()) / 86400000);
  const searchedAt = new Date().toISOString();
  const offers = normaliseRates(
    json,
    Array.isArray(contentData) ? contentData : [],
    nights,
    searchedAt,
  );
  const ranked = rankOffers(offers, params.purpose).slice(0, 10);
  offerCache.set(cacheKey, { at: Date.now(), offers: ranked });
  return { offers: ranked, cached: false };
}

const photoCache = new Map<string, { at: number; photos: HotelPhotos }>();
const PHOTO_TTL_MS = 5 * 60 * 1000;

export async function fetchHotelPhotos(hotelId: string): Promise<HotelPhotos> {
  const hit = photoCache.get(hotelId);
  if (hit && Date.now() - hit.at < PHOTO_TTL_MS) return hit.photos;

  const json = await request(
    `/data/hotel?hotelId=${encodeURIComponent(hotelId)}`,
    { timeout: 10000 },
  );
  const data = (json as { data?: Record<string, unknown> }).data ?? {};
  const images = Array.isArray(data.hotelImages) ? data.hotelImages : [];
  const hotelPhotos: HotelPhoto[] = [];
  for (const image of images) {
    const url = (image as { url?: unknown })?.url;
    if (typeof url !== "string" || !isAllowedPhotoUrl(url)) continue;
    const hd = (image as { urlHd?: unknown })?.urlHd;
    const caption = (image as { caption?: unknown })?.caption;
    hotelPhotos.push({
      url,
      hd: typeof hd === "string" && isAllowedPhotoUrl(hd) ? hd : url,
      caption:
        typeof caption === "string" && caption.trim()
          ? caption.trim()
          : "Hotel photo",
    });
    if (hotelPhotos.length >= 12) break;
  }

  const rooms: HotelPhotos["rooms"] = {};
  const rawRooms = Array.isArray(data.rooms) ? data.rooms : [];
  for (const room of rawRooms) {
    const id = (room as { id?: unknown })?.id;
    if (typeof id !== "string" && typeof id !== "number") continue;
    const roomName = (room as { roomName?: unknown })?.roomName;
    const photosRaw = (room as { photos?: unknown })?.photos;
    const photos: HotelPhoto[] = [];
    if (Array.isArray(photosRaw)) {
      for (const photo of photosRaw) {
        const url = (photo as { url?: unknown })?.url;
        if (typeof url !== "string" || !isAllowedPhotoUrl(url)) continue;
        const description = (photo as { imageDescription?: unknown })
          ?.imageDescription;
        photos.push({
          url,
          hd: url,
          caption:
            typeof description === "string" && description.trim()
              ? description.trim()
              : "Room photo",
        });
        if (photos.length >= 4) break;
      }
    }
    rooms[String(id)] = {
      roomName:
        typeof roomName === "string" && roomName.trim()
          ? roomName.trim()
          : "Room",
      photos,
    };
  }

  const photos: HotelPhotos = { hotelId, hotelPhotos, rooms };
  photoCache.set(hotelId, { at: Date.now(), photos });
  return photos;
}

export async function prebookOffer(
  offerId: string,
  expectedCurrency: Currency,
): Promise<PrebookResult> {
  const json = await request("/rates/prebook", {
    method: "POST",
    timeout: 20000,
    body: { offerId, usePaymentSdk: false },
  });
  const data = (json as { data?: Record<string, unknown> })?.data ?? {};
  const price = data.price;
  const currency =
    typeof data.currency === "string" ? data.currency.toUpperCase() : "";
  const prebookId = data.prebookId;
  const difference = data.priceDifferencePercent;
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
    throw new HotelApiError("The hotel did not return a final price.");
  }
  if (!isCurrency(currency) || currency !== expectedCurrency) {
    throw new HotelApiError("The hotel did not return a price in the chosen currency.");
  }
  if (typeof prebookId !== "string" || !prebookId) {
    throw new HotelApiError("The hotel did not confirm the offer.");
  }
  return {
    total: Math.round(price * 100) / 100,
    currency,
    prebookId,
    priceDifferencePercent:
      typeof difference === "number" && Number.isFinite(difference)
        ? difference
        : null,
    verifiedAt: new Date().toISOString(),
  };
}
