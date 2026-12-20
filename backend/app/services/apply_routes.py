from __future__ import annotations

import math
from pydantic import ValidationError

from ..hotels import selected_hotels
from ..models import HotelOffer, Plan, RouteLocation
from .routing import route_plan


async def apply_hotel_routes(row: dict, hotel: dict | None = None) -> Plan:
    """Apply the hotel-driven route pass to a saved plan row.

    Mirrors the original select_hotel behaviour: with no usable starting
    location / commute mode, every day is marked unavailable; otherwise the
    route pass runs when destination coordinates and a hotel snapshot exist.
    """
    plan = Plan.model_validate(row.get("plan") or {})
    preferences = row.get("preferences") or {}
    start_location = preferences.get("startLocation")
    commute_mode = preferences.get("commuteMode")
    try:
        origin = RouteLocation.model_validate(start_location)
    except (ValidationError, TypeError):
        origin = None

    if origin is None or commute_mode not in ("car", "fly_then_rent"):
        for day in plan.days:
            day.route_status = "unavailable"
            day.route_message = "Starting location is missing. Create a new plan with a selected starting place."
            day.route_points = []
            day.route_url = None
    elif commute_mode == "fly_then_rent" and not origin.is_airport:
        for day in plan.days:
            day.route_status = "unavailable"
            day.route_message = "Choose an arrival airport to route a fly-then-rent trip."
            day.route_points = []
            day.route_url = None
    else:
        try:
            destination = (float(row["lat"]), float(row["lon"]))
        except (KeyError, TypeError, ValueError):
            destination = None
        if destination and (
            not math.isfinite(destination[0])
            or not math.isfinite(destination[1])
            or not -90 <= destination[0] <= 90
            or not -180 <= destination[1] <= 180
        ):
            destination = None
        if destination is None:
            for day in plan.days:
                day.route_status = "unavailable"
                day.route_message = "Destination coordinates are unavailable."
                day.route_points = []
                day.route_url = None
        else:
            if hotel is None:
                selected = selected_hotels(row)
                hotel = row.get("hotel") or (selected[0] if selected else None)
            hotel_by_day_id: dict[str, HotelOffer] = {}
            for selected in selected_hotels(row):
                try:
                    offer = HotelOffer.model_validate(selected)
                except Exception:
                    continue
                for key in (offer.offer_id, offer.hotel_id):
                    if key:
                        hotel_by_day_id[key] = offer
            await route_plan(
                plan,
                origin=origin,
                commute_mode=commute_mode,
                destination=destination,
                destination_name=str(row.get("place") or ""),
                destination_country=row.get("country"),
                hotel=HotelOffer.model_validate(hotel),
                hotel_by_day_id=hotel_by_day_id,
            )
    return plan
