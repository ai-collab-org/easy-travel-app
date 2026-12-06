from __future__ import annotations

import json
from json_repair import repair_json
import re
from datetime import date, datetime, timedelta, timezone
import httpx
from fastapi import HTTPException
from .config import settings
from .geo import geocode_place, search_places
from .models import CreatePlanRequest, Day, Plan, Weather
from .weather import fetch_weather
from .services.routing import routing_service


def add_month(day: date) -> date:
    year = day.year + (1 if day.month == 12 else 0)
    month = 1 if day.month == 12 else day.month + 1
    # Clamp to the last day of the target month.
    next_month = date(year + (1 if month == 12 else 0), 1 if month == 12 else month + 1, 1)
    last = next_month - timedelta(days=1)
    return date(year, month, min(day.day, last.day))


def validate_range(start: str, end: str) -> tuple[date, date]:
    try:
        start_d = date.fromisoformat(start)
        end_d = date.fromisoformat(end)
    except ValueError:
        raise HTTPException(400, "Dates must use YYYY-MM-DD.")
    today = date.today()
    horizon = date(today.year + 2, 12, 31)
    if start_d < today:
        raise HTTPException(400, "The start date cannot be in the past.")
    if end_d < start_d:
        raise HTTPException(400, "The end date must be on or after the start date.")
    if end_d > add_month(start_d):
        raise HTTPException(400, "A trip can be at most one calendar month.")
    if end_d > horizon:
        raise HTTPException(400, "The end date is beyond the allowed horizon.")
    return start_d, end_d


def split_occupancies(adults: int, ages: list[int], rooms: int) -> tuple[list[dict], list[str]]:
    if rooms > adults:
        raise HTTPException(400, "Each room needs at least one adult. Reduce the rooms.")
    guests = adults + len(ages)
    if guests > 9:
        raise HTTPException(400, "Up to 9 guests are supported.")
    base, extra = divmod(adults, rooms)
    occupancies = [
        {"adults": base + (1 if i < extra else 0), "children": []} for i in range(rooms)
    ]
    for i, age in enumerate(ages):
        occupancies[i % rooms]["children"].append(age)
    summary = []
    for i, occ in enumerate(occupancies):
        kids = (
            f" + {len(occ['children'])} {'child' if len(occ['children']) == 1 else 'children'}"
            f" ({', '.join(map(str, occ['children']))})"
            if occ["children"]
            else ""
        )
        summary.append(
            f"Room {i + 1}: {occ['adults']} {'adult' if occ['adults'] == 1 else 'adults'}{kids}"
        )
    return occupancies, summary


def nights_for(start: str, end: str) -> int:
    return (date.fromisoformat(end) - date.fromisoformat(start)).days + 1


def preference_summary(req: CreatePlanRequest) -> str:
    interests = ", ".join(req.interests) if req.interests else "no specific interests"
    purpose = "Work trip" if req.purpose == "work" else "Leisure trip"
    return f"{purpose} · {interests} · {req.pace} pace"


PRICE_IN_SENTENCE = re.compile(
    r"[$₹€£]\s?\d|\b\d[\d,.]*\s?(usd|dollars|inr|rupees|eur|euros|cad|aud)\b",
    re.I,
)
PRICE_FRAGMENT = re.compile(r"\(?\s*[$₹€£][\d.,]+\s*\)?")


def strip_prices(text: str) -> str:
    sentences = re.split(r"(?<=[.!?])\s+", text)
    kept = [s for s in sentences if not PRICE_IN_SENTENCE.search(s)]
    return PRICE_FRAGMENT.sub("", " ".join(kept)).replace("  ", " ").strip()


def _parse_json(content: str) -> dict:
    text = content.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        try:
            repaired = repair_json(text, return_objects=True)
            if isinstance(repaired, dict) and repaired:
                return repaired
        except Exception:
            pass
        start = text.find("{")
        end = text.rfind("}")
        if start >= 0 and end > start:
            try:
                return json.loads(text[start : end + 1])
            except json.JSONDecodeError:
                pass
        raise HTTPException(502, "The model returned unreadable JSON.")


async def call_model(req: CreatePlanRequest, weather: dict[str, Weather]) -> Plan:
    if not settings.model_api_key:
        raise HTTPException(502, "No model is configured.")
    dates = []
    current = date.fromisoformat(req.start)
    end = date.fromisoformat(req.end)
    while current <= end:
        dates.append(current.isoformat())
        current += timedelta(days=1)
    weather_payload = {
        day: (weather[day].model_dump(by_alias=True) if day in weather else None)
        for day in dates
    }
    prompt = f"""Plan a trip. Reply with JSON only, no prose around it, matching exactly:
{{"summary":string,"days":[{{"date":"YYYY-MM-DD","weather":{{"tmax":number,"tmin":number,"code":number,"precip":number|null}}|null,"meals":string[],"travelTime":string,"cost":number,"sightseeing":string}}]}}

Rules, all mandatory:
- Write in English.
- Exactly one day object per date listed, in order, starting {req.start} and ending {req.end}.
- There is NO hotel field in the reply. Do not name a hotel or mention hotel prices, rates, availability or booking.
- cost is ONE estimated number per person for that day, in {req.currency}, covering meals and local transport ONLY. It must exclude accommodation. Never write a price, rate, per-night figure, currency amount, quote or availability anywhere else. The only number allowed is cost.
- meals: exactly 2 short suggestions, no prices. travelTime: one short string. sightseeing: 2 to 3 sentences of suggestions, not verified facts, no prices.
- Copy the weather value for each date exactly as given. If it is null, set it to null and do not describe the weather.
- Do not invent precise facts about named venues, ticket prices, or opening times.
- One destination only. Keep each day walkable and leave room to change it.
- The trip is for {req.adults} adult(s) and {len(req.children_ages)} child(ren). It is a {req.purpose} trip. Pace: {req.pace}. Interests: {', '.join(req.interests) if req.interests else 'none specified'}.
Place: {req.place.name}{', ' + req.place.country if req.place.country else ''}
Dates: {req.start} to {req.end}
Currency for every cost: {req.currency}
Weather by date: {json.dumps(weather_payload)}"""
    try:
        async with httpx.AsyncClient(timeout=125) as client:
            res = await client.post(
                f"{settings.model_base_url}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.model_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.model_id,
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.3,
                    "max_tokens": 8192,
                    "response_format": {"type": "json_object"},
                },
            )
    except httpx.TimeoutException:
        raise HTTPException(504, "The model timed out.")
    except Exception:
        raise HTTPException(502, "The model did not respond.")
    if res.status_code >= 400:
        raise HTTPException(502, f"The model returned {res.status_code}.")
    try:
        content = res.json()["choices"][0]["message"]["content"]
    except Exception:
        raise HTTPException(502, "The model returned an unreadable reply.")
    raw = _parse_json(content)
    days = []
    for item in raw.get("days") or []:
        if not isinstance(item, dict):
            continue
        day = dict(item)
        raw_cost = day.get("cost")
        if raw_cost is None:
            raw_cost = day.get("costUSD")
        if isinstance(raw_cost, str):
            try:
                raw_cost = float(raw_cost)
            except ValueError:
                raw_cost = None
        day["cost"] = raw_cost
        day["meals"] = [str(meal) for meal in day.get("meals") or []]
        day["sightseeing"] = strip_prices(str(day.get("sightseeing") or ""))
        days.append(day)
    raw["days"] = days
    try:
        plan = Plan.model_validate(raw)
    except Exception as exc:
        raise HTTPException(502, f"The plan did not match the schema: {exc}")
    if len(plan.days) != len(dates) or any(
        plan.days[i].date != dates[i] for i in range(len(dates))
    ):
        raise HTTPException(502, "The plan did not cover every date in order.")
    return plan


async def create_plan(req: CreatePlanRequest) -> dict:
    start_d, end_d = validate_range(req.start, req.end)
    split_occupancies(req.adults, req.children_ages, req.rooms)
    resolved = req.place
    if resolved.lat is None or resolved.lon is None:
        geo = await geocode_place(req.place.name, req.place.address)
        if not geo:
            raise HTTPException(400, "Could not locate that place. Pick it again.")
        resolved = req.place.model_copy(
            update={
                "lat": geo["lat"],
                "lon": geo["lon"],
                "timezone": geo.get("timezone"),
                "country": req.place.country or geo.get("country"),
            }
        )
    weather = await fetch_weather(
        resolved.lat or 0,
        resolved.lon or 0,
        req.start,
        req.end,
        date.today(),
        resolved.timezone,
    )
    plan = await call_model(req.model_copy(update={"place": resolved}), weather)
    # Model weather is copied from our map; force nulls for days outside it.
    for day in plan.days:
        if day.date not in weather:
            day.weather = None

    start_coords = (resolved.lat or 0, resolved.lon or 0)
    if req.start_location:
        start_geo = await geocode_place(req.start_location, "")
        if not start_geo:
            raise HTTPException(400, "Could not locate the starting location.")
        start_coords = (start_geo["lat"], start_geo["lon"])

    destination_coords = (resolved.lat or 0, resolved.lon or 0)
    commute_mode = req.commute_mode
    current_origin = start_coords
    total_dist = 0

    for index, day in enumerate(plan.days):
        route_buffer = 10800 if commute_mode == "fly_then_rent" and index == 0 else 0
        route = await routing_service.calculate_daily_route(
            [current_origin, destination_coords],
            mode=commute_mode,
        )
        day.actual_travel_time = (route["duration"] + route_buffer) // 60
        day.route_geometry = route["geometries"]
        day.commute_type = commute_mode
        day.route_url = (
            "https://www.google.com/maps/dir/?api=1"
            f"&origin={current_origin[0]},{current_origin[1]}"
            f"&destination={destination_coords[0]},{destination_coords[1]}"
            "&travelmode=driving"
        )
        total_dist += route["distance"]
        current_origin = destination_coords

        if day.actual_travel_time > 480:
            day.sightseeing = f"[Warning: Long travel day] {day.sightseeing}"

    plan.commute_mode = commute_mode
    plan.total_distance = total_dist

    # Validation Loop: Check for daily driving limits (e.g., 8 hours = 480 mins)
    for day in plan.days:
        if day.actual_travel_time and day.actual_travel_time > 480:
             # In a full implementation, we would trigger a regeneration or warn the user
             day.sightseeing = f"[Warning: Long travel day] {day.sightseeing}"

    doc = {
        "place": resolved.name,
        "country": resolved.country,
        "place_id": resolved.place_id or None,
        "start_location": req.start_location,
        "commute_mode": req.commute_mode,
        "lat": resolved.lat,
        "lon": resolved.lon,
        "timezone": resolved.timezone,
        "start_date": req.start,
        "end_date": req.end,
        "preference": preference_summary(req),
        "adults": req.adults,
        "children_ages": req.children_ages,
        "rooms": req.rooms,
        "purpose": req.purpose,
        "preferences": {"interests": req.interests, "pace": req.pace},
        "nationality": req.nationality,
        "currency": req.currency,
        "budget_min": req.budget_min,
        "budget_max": req.budget_max,
        "hotel": None,
        "source": "model",
        "plan": plan.model_dump(by_alias=True),
    }
    from .repo import repo

    return await repo.insert_plan(doc)


async def suggest_places(q: str) -> list[dict]:
    from .nuitee import search_places as nuitee_places

    try:
        rows = await nuitee_places(q)
        if rows:
            return rows
    except Exception:
        pass
    return await search_places(q)
