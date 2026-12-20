from __future__ import annotations

import asyncio
import math

import httpx
from fastapi import HTTPException

from .config import settings
from .models import Plan

ID_KEYS = ("offerId", "offer_id", "hotelId", "hotel_id")

DESTINATION_RADIUS_KM = 25.0
CLUSTER_RADIUS_KM = 20.0
FALLBACK_PLACE = "Other area"

_reverse_cache: dict[tuple[float, float], str | None] = {}
_reverse_lock = asyncio.Lock()
_reverse_last = 0.0
NOMINATIM_MIN_INTERVAL_SECONDS = 1.0


def selected_hotels(row: dict) -> list[dict]:
    """Return the plan's selected hotels: the "hotels" list, or the legacy
    single "hotel" value when no list exists."""
    hotels = row.get("hotels")
    if isinstance(hotels, list) and hotels:
        return [h for h in hotels if isinstance(h, dict) and h]
    hotel = row.get("hotel")
    if isinstance(hotel, dict) and hotel:
        return [hotel]
    return []


def item_ids(item: dict) -> set[str]:
    """Collect every hotel identifier alias present on an offer/snapshot."""
    ids: set[str] = set()
    for key in ID_KEYS:
        value = item.get(key)
        if isinstance(value, str) and value:
            ids.add(value)
    return ids


def hotel_ids(hotels: list[dict]) -> set[str]:
    ids: set[str] = set()
    for hotel in hotels:
        if isinstance(hotel, dict):
            ids.update(item_ids(hotel))
    return ids


def offer_key(offer: dict) -> tuple[str, str]:
    offer_id = offer.get("offerId") or offer.get("offer_id")
    hotel_id = offer.get("hotelId") or offer.get("hotel_id")
    return (str(offer_id or ""), str(hotel_id or ""))


def day_hotel_id(day: dict) -> str | None:
    for key in ("hotelId", "hotel_id"):
        value = day.get(key)
        if isinstance(value, str) and value:
            return value
    return None


def _plan_days(row: dict):
    plan_data = row.get("plan")
    if plan_data is None:
        return []
    if isinstance(plan_data, Plan):
        return list(plan_data.days)
    if isinstance(plan_data, dict):
        days = plan_data.get("days")
        if isinstance(days, list):
            return [d for d in days if isinstance(d, dict)]
    return []


def _offers(row: dict) -> list[dict]:
    offers = row.get("hotel_offers")
    if isinstance(offers, list):
        return [offer for offer in offers if isinstance(offer, dict)]
    return []


def known_hotel_ids(row: dict) -> set[str]:
    known = hotel_ids(selected_hotels(row))
    for offer in _offers(row):
        known.update(item_ids(offer))
    return known


def resolve_hotel_reference(row: dict, reference: str | None) -> dict | None:
    """Resolve an offerId or hotelId against selected hotels and searched offers."""
    if not reference or not isinstance(reference, str):
        return None
    for candidate in selected_hotels(row) + _offers(row):
        if reference in item_ids(candidate):
            return candidate
    return None


def merge_offers(base: list[dict] | None, extra: list[dict] | None) -> list[dict]:
    """Merge offer lists, deduplicating by (offerId, hotelId) and by
    (hotelId, roomName) so a fresh tagged offer replaces a legacy untagged one."""
    merged: list[dict] = []
    pair_index: dict[tuple[str, str], int] = {}
    room_index: dict[tuple[str, str], int] = {}

    def add(offer: dict, fresh: bool) -> None:
        if not isinstance(offer, dict):
            return
        key = offer_key(offer)
        if key == ("", ""):
            return
        hotel_id = str(offer.get("hotelId") or offer.get("hotel_id") or "")
        room = str(offer.get("roomName") or offer.get("room_name") or "")
        room_key = (hotel_id, room) if hotel_id and room else None
        idx = pair_index.get(key)
        if idx is None and room_key is not None and room_key in room_index:
            idx = room_index[room_key]
            existing = merged[idx]
            if fresh:
                merged[idx] = {
                    **existing,
                    **offer,
                    "place": offer.get("place") or existing.get("place"),
                }
                pair_index.pop(offer_key(existing), None)
                pair_index[key] = idx
                room_index[room_key] = idx
            return
        if idx is not None:
            existing = merged[idx]
            if fresh or not existing.get("place"):
                merged[idx] = {
                    **existing,
                    **offer,
                    "place": offer.get("place") or existing.get("place"),
                }
            pair_index[key] = idx
            if room_key is not None:
                room_index[room_key] = idx
            return
        idx = len(merged)
        merged.append(offer)
        pair_index[key] = idx
        if room_key is not None:
            room_index[room_key] = idx

    for item in base or []:
        add(item, False)
    for item in extra or []:
        add(item, True)
    return merged


def apply_refinement_preservation(target: dict, row: dict) -> dict:
    """Carry selected hotels, offers and unchanged day assignments into a refined row."""
    target_hotels = selected_hotels(target)
    if target_hotels:
        row["hotels"] = target_hotels
        row["hotel"] = target_hotels[0]

    merged = merge_offers(target.get("hotel_offers"), row.get("hotel_offers"))
    row["hotel_offers"] = merged or None

    target_days: dict[str, str] = {}
    target_plan = target.get("plan")
    if isinstance(target_plan, dict):
        for day in target_plan.get("days") or []:
            if isinstance(day, dict) and day.get("date"):
                hid = day_hotel_id(day)
                if hid:
                    target_days[str(day["date"])] = hid
    plan = row.get("plan")
    if isinstance(plan, dict):
        for day in plan.get("days") or []:
            if not isinstance(day, dict) or day_hotel_id(day) is not None:
                continue
            carried = target_days.get(str(day.get("date") or ""))
            if carried:
                day.pop("hotel_id", None)
                day["hotelId"] = carried
    return row


def _coords(item: dict) -> tuple[float, float] | None:
    lat = item.get("lat")
    lon = item.get("lon")
    if isinstance(lat, bool) or isinstance(lon, bool):
        return None
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
        return None
    lat, lon = float(lat), float(lon)
    if not (math.isfinite(lat) and math.isfinite(lon)):
        return None
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None
    return (lat, lon)


def _distance_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 6371.0 * 2 * math.asin(min(1.0, math.sqrt(h)))


def _place_of(item: dict) -> str:
    value = item.get("place")
    return value.strip() if isinstance(value, str) and value.strip() else ""


def _reverse_label(data: dict) -> str | None:
    address = data.get("address") if isinstance(data.get("address"), dict) else {}
    for key in (
        "city",
        "town",
        "village",
        "municipality",
        "suburb",
        "state_district",
        "county",
        "state",
    ):
        value = str(address.get(key) or "").strip()
        if value:
            return value[:80]
    name = str(data.get("name") or "").strip()
    return name[:80] if name else None


async def reverse_place_name(lat: float, lon: float) -> str | None:
    """Resolve the locality name for a coordinate through Nominatim (cached, rate-limited)."""
    global _reverse_last
    key = (round(lat, 2), round(lon, 2))
    if key in _reverse_cache:
        return _reverse_cache[key]
    params = {
        "format": "jsonv2",
        "lat": f"{lat:.6f}",
        "lon": f"{lon:.6f}",
        "zoom": 12,
        "addressdetails": 1,
    }
    data: dict | None = None
    async with _reverse_lock:
        now = asyncio.get_running_loop().time()
        wait = NOMINATIM_MIN_INTERVAL_SECONDS - (now - _reverse_last)
        if wait > 0:
            await asyncio.sleep(wait)
        try:
            async with httpx.AsyncClient(timeout=8) as client:
                res = await client.get(
                    f"{settings.nominatim_base_url}/reverse",
                    params=params,
                    headers={"User-Agent": "Travio travel planner"},
                )
            if res.status_code < 400:
                parsed = res.json()
                if isinstance(parsed, dict):
                    data = parsed
        except Exception:
            data = None
        finally:
            _reverse_last = asyncio.get_running_loop().time()
    label = _reverse_label(data) if isinstance(data, dict) else None
    if label:
        _reverse_cache[key] = label
    return label


async def ensure_offer_places(row: dict) -> bool:
    """Fill a missing `place` on offers and selected hotels so hotels from
    different searches are shown as separate place segments.

    Offers near the destination get the destination's place. Offers far from
    it are clustered by proximity and named through reverse geocoding (or an
    existing tagged place when one is nearby). Returns True if a place was set.
    """
    offers = [o for o in (row.get("hotel_offers") or []) if isinstance(o, dict)]
    selected = selected_hotels(row)
    candidates = offers + selected
    targets = [item for item in candidates if not _place_of(item)]
    if not targets:
        return False

    place_name = str(row.get("place") or "").strip()
    destination = _coords({"lat": row.get("lat"), "lon": row.get("lon")})

    known: list[tuple[str, tuple[float, float]]] = []
    if place_name and destination:
        known.append((place_name, destination))
    for item in candidates:
        name = _place_of(item)
        coords = _coords(item)
        if name and coords:
            known.append((name, coords))

    def nearest_known(coords: tuple[float, float]) -> tuple[str | None, float | None]:
        best: tuple[str | None, float | None] = (None, None)
        for name, point in known:
            dist = _distance_km(coords, point)
            if best[1] is None or dist < best[1]:
                best = (name, dist)
        return best

    changed = False
    pending: list[dict] = []
    for item in targets:
        coords = _coords(item)
        if coords is None:
            if place_name:
                item["place"] = place_name
                changed = True
            continue
        if (
            destination
            and place_name
            and _distance_km(coords, destination) <= DESTINATION_RADIUS_KM
        ):
            item["place"] = place_name
            changed = True
            continue
        name, dist = nearest_known(coords)
        if name and dist is not None and dist <= DESTINATION_RADIUS_KM:
            item["place"] = name
            changed = True
            continue
        pending.append(item)

    clusters: list[list[dict]] = []
    for item in pending:
        coords = _coords(item)
        placed = False
        if coords is not None:
            for cluster in clusters:
                anchor = _coords(cluster[0])
                if anchor and _distance_km(coords, anchor) <= CLUSTER_RADIUS_KM:
                    cluster.append(item)
                    placed = True
                    break
        if not placed:
            clusters.append([item])

    for cluster in clusters:
        anchor = _coords(cluster[0])
        label: str | None = None
        if anchor is not None:
            name, dist = nearest_known(anchor)
            if name and dist is not None and dist <= DESTINATION_RADIUS_KM:
                label = name
            else:
                label = await reverse_place_name(*anchor)
        if not label:
            label = FALLBACK_PLACE
        for item in cluster:
            item["place"] = label
        changed = True
        if anchor is not None and label != FALLBACK_PLACE:
            known.append((label, anchor))
    return changed


def validate_hotel_assignment(row: dict) -> list[dict]:
    """Validate that day -> hotel assignments reference known hotels.
    Returns the selected hotels."""
    hotels = selected_hotels(row)
    known = known_hotel_ids(row)
    days = _plan_days(row)
    for index, day in enumerate(days):
        hid = day_hotel_id(day)
        if hid is not None and hid not in known:
            raise HTTPException(
                400,
                f"Day {day.get('date') or index + 1} references unknown hotel.",
            )
    return hotels
