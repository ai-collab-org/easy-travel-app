import { NextResponse } from "next/server";
import { z } from "zod";
import { splitOccupancies } from "@/lib/input";
import { HotelApiError, searchHotelOffers } from "@/lib/nuitee";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BodySchema = z.object({
  placeId: z.string().trim().min(1),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  adults: z.number().int().min(1).max(9),
  childrenAges: z.array(z.number().int().min(0).max(17)).max(8),
  rooms: z.number().int().min(1).max(5),
  nationality: z.string().regex(/^[A-Z]{2}$/),
  purpose: z.enum(["leisure", "work"]),
  currency: z.enum(["USD", "INR", "CAD", "AUD", "EUR"]),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check the trip details and try again." },
      { status: 400 },
    );
  }
  const data = parsed.data;
  const split = splitOccupancies(data.adults, data.childrenAges, data.rooms);
  if (!split.ok) {
    return NextResponse.json({ error: split.message }, { status: 400 });
  }

  try {
    const result = await searchHotelOffers({
      placeId: data.placeId,
      start: data.start,
      end: data.end,
      occupancies: split.occupancies,
      nationality: data.nationality,
      purpose: data.purpose,
      currency: data.currency,
    });
    return NextResponse.json({
      offers: result.offers,
      cached: result.cached,
      summary: split.summary,
    });
  } catch (error) {
    const message =
      error instanceof HotelApiError
        ? error.message
        : "The hotel search failed. Try again.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
