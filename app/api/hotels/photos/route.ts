import { NextResponse } from "next/server";
import { HotelApiError, fetchHotelPhotos } from "@/lib/nuitee";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const hotelId = new URL(request.url).searchParams.get("hotelId")?.trim();
  if (!hotelId || !/^[a-zA-Z0-9_-]{2,40}$/.test(hotelId)) {
    return NextResponse.json({ error: "Invalid hotel." }, { status: 400 });
  }
  try {
    const photos = await fetchHotelPhotos(hotelId);
    return NextResponse.json(photos);
  } catch (error) {
    const message =
      error instanceof HotelApiError
        ? "More photos are unavailable right now."
        : "More photos are unavailable right now.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
