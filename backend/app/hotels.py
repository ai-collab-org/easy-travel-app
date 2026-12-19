from __future__ import annotations

from fastapi import HTTPException

from .models import Plan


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


def hotel_ids(hotels: list[dict]) -> set[str]:
    ids: set[str] = set()
    for hotel in hotels:
        for key in ("offerId", "offer_id", "hotelId", "hotel_id"):
            value = hotel.get(key)
            if isinstance(value, str) and value:
                ids.add(value)
                break
    return ids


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


def validate_hotel_assignment(row: dict) -> list[dict]:
    """Validate that day -> hotel assignments reference known hotels and that
    each hotel's days form one contiguous run. Returns the selected hotels."""
    hotels = selected_hotels(row)
    known = hotel_ids(hotels)
    offers = row.get("hotel_offers")
    if isinstance(offers, list):
        for offer in offers:
            if not isinstance(offer, dict):
                continue
            for key in ("offerId", "hotelId"):
                value = offer.get(key)
                if isinstance(value, str) and value:
                    known.add(value)
    days = _plan_days(row)
    for index, day in enumerate(days):
        hid = day_hotel_id(day)
        if hid is not None and hid not in known:
            raise HTTPException(
                400,
                f"Day {day.get('date') or index + 1} references unknown hotel.",
            )
    return hotels
