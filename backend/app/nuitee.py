from __future__ import annotations

from datetime import date, datetime, timezone
import math
from urllib.parse import quote, urlparse
import httpx
from cachetools import TTLCache
from fastapi import HTTPException
from .config import settings
from .models import HotelOffer, HotelPhotos, Photo, RoomPhotos, TaxLine

offer_cache: TTLCache = TTLCache(maxsize=64, ttl=300)
photo_cache: TTLCache = TTLCache(maxsize=64, ttl=300)
hotel_location_cache: TTLCache = TTLCache(maxsize=128, ttl=1800)


def _coordinate(hotel: dict, *keys: str, minimum: float, maximum: float) -> float | None:
    for key in keys:
        value = hotel.get(key)
        if isinstance(value, (int, float)) and math.isfinite(value) and minimum <= value <= maximum:
            return float(value)
    return None


def allowed_photo(url: str | None) -> bool:
    if not url:
        return False
    try:
        parsed = urlparse(url)
        host = (parsed.hostname or "").lower()
        if parsed.scheme != "https" or not host or "." not in host:
            return False
        if host in ("localhost",) or host.endswith(".local"):
            return False
        if host.replace(".", "").isdigit():
            return False
        return True
    except Exception:
        return False


async def _request(path: str, *, method: str = "GET", body: dict | None = None, timeout: float = 15):
    if not settings.hotel_api_key:
        raise HTTPException(500, "Hotel API key is not configured.")
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            res = await client.request(
                method,
                f"{settings.hotel_base_url}{path}",
                headers={
                    "X-API-Key": settings.hotel_api_key,
                    **({"Content-Type": "application/json"} if body else {}),
                },
                json=body,
            )
    except httpx.TimeoutException:
        raise HTTPException(504, "The hotel service timed out.")
    except Exception:
        raise HTTPException(502, "The hotel service did not respond.")
    if res.status_code >= 400:
        try:
            message = res.json().get("error", {}).get("description")
        except Exception:
            message = None
        text = (message or "").lower()
        if "prebook" in text or "availability" in text or "sold out" in text:
            raise HTTPException(
                409,
                "This hotel rate is no longer available. Search again to refresh the live offers.",
            )
        raise HTTPException(502, message or f"Hotel service returned {res.status_code}.")
    return res.json()


async def search_places(query: str) -> list[dict]:
    params = {"textQuery": query, "type": "locality"}
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            res = await client.get(
                f"{settings.hotel_base_url}/data/places",
                headers={"X-API-Key": settings.hotel_api_key},
                params=params,
            )
        if res.status_code >= 400:
            params.pop("type")
            async with httpx.AsyncClient(timeout=8) as client:
                res = await client.get(
                    f"{settings.hotel_base_url}/data/places",
                    headers={"X-API-Key": settings.hotel_api_key},
                    params=params,
                )
        if res.status_code >= 400:
            return []
        rows = res.json().get("data") or []
    except Exception:
        return []
    out = []
    for row in rows:
        if not row.get("placeId") or not row.get("displayName"):
            continue
        out.append(
            {
                "placeId": row["placeId"],
                "name": row["displayName"],
                "address": row.get("formattedAddress") or "",
                "country": None,
                "admin1": None,
                "lat": None,
                "lon": None,
                "timezone": None,
                "source": "nuitee",
            }
        )
        if len(out) >= 8:
            break
    return out


def _taxes(rate: dict) -> list[TaxLine]:
    raw = (rate.get("retailRate") or {}).get("taxesAndFees") or []
    out = []
    seen = set()
    for tax in raw[:6]:
        key = (tax.get("description"), tax.get("amount"), tax.get("currency"))
        if key in seen:
            continue
        seen.add(key)
        out.append(
            TaxLine(
                description=tax.get("description") or "Tax or fee",
                included=bool(tax.get("included")),
                amount=tax.get("amount") if isinstance(tax.get("amount"), (int, float)) else None,
                currency=str(tax.get("currency") or "USD").upper(),
            )
        )
    return out


def normalise_offers(payload: dict, content: list[dict], nights: int, searched_at: str, currency: str) -> list[HotelOffer]:
    by_id = {row.get("id"): row for row in content if row.get("id")}
    offers: list[HotelOffer] = []
    for raw in payload.get("data") or []:
        hotel_id = raw.get("hotelId")
        hotel = by_id.get(hotel_id)
        if not hotel_id or not hotel:
            continue
        room_types = raw.get("roomTypes") or []
        best = None
        for room_type in room_types:
            offer_rate = room_type.get("offerRetailRate") or {}
            amount = offer_rate.get("amount")
            code = str(offer_rate.get("currency") or "").upper()
            if not isinstance(amount, (int, float)) or amount <= 0 or code != currency:
                continue
            if best is None or amount < best[1]:
                best = (room_type, amount)
        if not best:
            continue
        room_type, total = best
        rates = room_type.get("rates") or []
        first = rates[0] if rates else {}
        mapped = []
        for rate in rates:
            value = rate.get("mappedRoomId")
            if value is not None and str(value) not in mapped:
                mapped.append(str(value))
        name = (hotel.get("name") or "").strip()
        if not name:
            continue
        photo = hotel.get("main_photo")
        offers.append(
            HotelOffer(
                offerId=str(room_type.get("offerId") or ""),
                hotelId=str(hotel_id),
                name=name,
                address=hotel.get("address") or "",
                lat=_coordinate(hotel, "latitude", "lat", minimum=-90, maximum=90),
                lon=_coordinate(hotel, "longitude", "lon", "lng", minimum=-180, maximum=180),
                stars=hotel.get("stars") if isinstance(hotel.get("stars"), int) else None,
                rating=hotel.get("rating") if isinstance(hotel.get("rating"), (int, float)) else None,
                photoUrl=photo if allowed_photo(photo) else None,
                roomName=(first.get("name") or "Room").strip(),
                roomId=mapped[0] if mapped else None,
                mappedRoomIds=mapped,
                total=round(float(total), 2),
                perNight=round(float(total) / max(nights, 1), 2),
                nights=nights,
                currency=currency,
                taxes=_taxes(first),
                searchedAt=searched_at,
            )
        )
    return [offer for offer in offers if offer.offer_id]


async def search_offers(
    place_id: str,
    start: str,
    end: str,
    occupancies: list[dict],
    nationality: str,
    purpose: str,
    currency: str,
) -> list[HotelOffer]:
    key = (place_id, start, end, str(occupancies), nationality, purpose, currency)
    if key in offer_cache:
        return offer_cache[key]
    checkout = (date.fromisoformat(end).toordinal() + 1)
    checkout_str = date.fromordinal(checkout).isoformat()
    payload = await _request(
        "/hotels/rates",
        method="POST",
        timeout=18,
        body={
            "placeId": place_id,
            "checkin": start,
            "checkout": checkout_str,
            "currency": currency,
            "guestNationality": nationality,
            "occupancies": occupancies,
            "limit": 20,
            "maxRatesPerHotel": 1,
            "roomMapping": True,
            "timeout": 12,
        },
    )
    ids = []
    for row in payload.get("data") or []:
        hotel_id = row.get("hotelId")
        if hotel_id and hotel_id not in ids:
            ids.append(hotel_id)
    if not ids:
        offer_cache[key] = []
        return []
    content = await _request(
        f"/data/hotels?hotelIds={','.join(ids)}", timeout=12
    )
    nights = max(1, date.fromisoformat(checkout_str).toordinal() - date.fromisoformat(start).toordinal())
    offers = normalise_offers(
        payload,
        content.get("data") or [],
        nights,
        datetime.now(timezone.utc).isoformat(),
        currency,
    )
    offers.sort(key=lambda offer: (-(offer.rating or 0), offer.total))
    offers = offers[:10]
    offer_cache[key] = offers
    return offers


async def hotel_photos(hotel_id: str) -> HotelPhotos:
    if hotel_id in photo_cache:
        return photo_cache[hotel_id]
    data = await _request(f"/data/hotel?hotelId={hotel_id}", timeout=12)
    hotel = data.get("data") or {}
    photos: list[Photo] = []
    for image in (hotel.get("hotelImages") or [])[:12]:
        url = image.get("url")
        if not allowed_photo(url):
            continue
        hd = image.get("urlHd")
        photos.append(
            Photo(
                url=url,
                hd=hd if allowed_photo(hd) else url,
                caption=(image.get("caption") or "Hotel photo").strip(),
            )
        )
        if len(photos) >= 12:
            break
    rooms: dict[str, RoomPhotos] = {}
    for room in hotel.get("rooms") or []:
        room_id = room.get("id")
        if room_id is None:
            continue
        room_photos = []
        for photo in (room.get("photos") or [])[:4]:
            url = photo.get("url")
            if not allowed_photo(url):
                continue
            room_photos.append(
                Photo(
                    url=url,
                    hd=url,
                    caption=(photo.get("imageDescription") or "Room photo").strip(),
                )
            )
            if len(room_photos) >= 4:
                break
        rooms[str(room_id)] = RoomPhotos(
            roomName=(room.get("roomName") or "Room").strip(),
            photos=room_photos,
        )
    result = HotelPhotos(
        hotelId=str(hotel_id),
        hotelPhotos=photos,
        rooms=rooms,
    )
    photo_cache[hotel_id] = result
    return result


async def hotel_coordinates(hotel_id: str) -> tuple[str | None, float | None, float | None]:
    if hotel_id in hotel_location_cache:
        return hotel_location_cache[hotel_id]
    data = await _request(f"/data/hotels?hotelIds={quote(hotel_id, safe='')}", timeout=12)
    rows = data.get("data") or []
    hotel = next(
        (row for row in rows if str(row.get("id") or "") == hotel_id),
        None,
    )
    if not hotel and len(rows) == 1:
        hotel = rows[0]
    if not hotel:
        result = (None, None, None)
    else:
        result = (
            hotel.get("name") if isinstance(hotel.get("name"), str) else None,
            _coordinate(hotel, "latitude", "lat", minimum=-90, maximum=90),
            _coordinate(hotel, "longitude", "lon", "lng", minimum=-180, maximum=180),
        )
    hotel_location_cache[hotel_id] = result
    return result


async def prebook(offer_id: str, expected_currency: str) -> dict:
    data = await _request(
        "/rates/prebook",
        method="POST",
        timeout=22,
        body={"offerId": offer_id, "usePaymentSdk": False},
    )
    result = data.get("data") or {}
    price = result.get("price")
    currency = str(result.get("currency") or "").upper()
    prebook_id = result.get("prebookId")
    if not isinstance(price, (int, float)) or price <= 0:
        raise HTTPException(502, "The hotel did not return a final price.")
    if currency != expected_currency:
        raise HTTPException(502, "The hotel did not return a price in the chosen currency.")
    if not prebook_id:
        raise HTTPException(502, "The hotel did not confirm the offer.")
    return {
        "total": round(float(price), 2),
        "currency": currency,
        "prebookId": prebook_id,
        "priceDifferencePercent": result.get("priceDifferencePercent"),
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
    }


async def book(
    prebook_id: str,
    holder: dict,
    guests: list[dict],
    card: dict | None = None,
) -> dict:
    """Complete a booking.

    The customer pays Travio through Stripe; the supplier is paid separately.
    With the sandbox key the supplier accepts ACC_CREDIT_CARD. A live key needs
    an agency/virtual card from the supplier agreement, which is not wired yet:
    callers must not capture the Stripe payment when this raises.
    """
    if not settings.hotel_api_key:
        raise HTTPException(500, "Hotel API key is not configured.")
    if settings.sandbox:
        payment = {"method": "ACC_CREDIT_CARD"}
        method = "ACC_CREDIT_CARD"
    elif card:
        payment = {
            "method": "CREDIT_CARD",
            "billingInfo": {
                "creditCardNumber": card.get("number", ""),
                "creditCardIdentifier": card.get("cvc", ""),
                "creditCardExpirationMonth": card.get("expiryMonth", ""),
                "creditCardExpirationYear": card.get("expiryYear", ""),
                "holderName": f"{holder.get('firstName', '')} {holder.get('lastName', '')}".strip(),
            },
        }
        method = "CREDIT_CARD"
    else:
        raise HTTPException(
            500,
            "Live bookings are not enabled: the supplier must be paid with an agency card. Nothing was charged.",
        )
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            res = await client.post(
                f"{settings.book_base_url}/rates/book",
                headers={
                    "X-API-Key": settings.hotel_api_key,
                    "accept": "application/json",
                    "Content-Type": "application/json",
                },
                json={
                    "prebookId": prebook_id,
                    "holder": holder,
                    "guests": guests,
                    "payment": payment,
                },
            )
    except httpx.TimeoutException:
        raise HTTPException(504, "The hotel booking service timed out.")
    except Exception:
        raise HTTPException(502, "The hotel booking service did not respond.")
    if res.status_code >= 400:
        try:
            error = res.json().get("error") or {}
        except Exception:
            error = {}
        description = error.get("description") or error.get("message") or ""
        text = f"{error.get('code') or ''} {description}".lower()
        if "sold out" in text or "availability" in text or "no longer" in text or "prebook" in text:
            raise HTTPException(
                409,
                "This rate is no longer available. Verify the hotel again before booking.",
            )
        if "payment method" in text or "4003" in text:
            raise HTTPException(
                502,
                "The hotel sandbox does not allow this card payment method. Nothing was charged.",
            )
        raise HTTPException(502, description or f"The hotel booking service returned {res.status_code}.")
    data = res.json().get("data") or {}
    booking_id = data.get("bookingId")
    if not booking_id:
        raise HTTPException(502, "The hotel did not confirm the booking.")
    return {
        "bookingId": booking_id,
        "status": data.get("status") or "CONFIRMED",
        "checkin": data.get("checkin"),
        "checkout": data.get("checkout"),
        "currency": (data.get("currency") or "").upper() or None,
        "price": data.get("price"),
        "hotel": data.get("hotel") or {},
        "method": method,
    }
