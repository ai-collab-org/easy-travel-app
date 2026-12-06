from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone as dt_timezone
import httpx
from zoneinfo import ZoneInfo
from .models import Weather

MET_USER_AGENT = "Travio/1.0 (https://travio-app-steel.vercel.app)"

SYMBOL_CODES = [
    ("heavyrainandthunder", 99),
    ("rainandthunder", 95),
    ("heavysnow", 75),
    ("snow", 73),
    ("lightsnow", 71),
    ("sleet", 66),
    ("heavyrain", 65),
    ("rain", 63),
    ("lightrain", 61),
    ("fog", 45),
    ("partlycloudy", 2),
    ("cloudy", 3),
    ("fair", 1),
    ("clear", 0),
]


def _symbol_code(symbol: str) -> int:
    symbol = (symbol or "").lower()
    for name, code in SYMBOL_CODES:
        if name in symbol:
            return code
    return 3


def _open_meteo_day(item: dict, index: int, dates: list) -> Weather:
    return Weather(
        tmax=item["temperature_2m_max"][index],
        tmin=item["temperature_2m_min"][index],
        code=item["weather_code"][index],
        precip=(item.get("precipitation_probability_max") or [None] * len(dates))[index],
    )


async def _fetch_open_meteo(
    lat: float, lon: float, start_d: date, end_d: date
) -> dict[str, Weather]:
    params = {
        "latitude": lat,
        "longitude": lon,
        "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
        "timezone": "auto",
        "forecast_days": 16,
    }
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            res = await client.get(
                "https://api.open-meteo.com/v1/forecast", params=params
            )
        if res.status_code >= 400:
            return {}
        daily = res.json().get("daily") or {}
        out: dict[str, Weather] = {}
        dates = daily.get("time") or []
        for i, day in enumerate(dates):
            try:
                current = date.fromisoformat(day)
            except ValueError:
                continue
            if start_d <= current <= end_d:
                out[day] = _open_meteo_day(daily, i, dates)
        return out
    except Exception:
        return {}


async def _fetch_metno(
    lat: float,
    lon: float,
    start_d: date,
    end_d: date,
    timezone_name: str | None,
) -> dict[str, Weather]:
    """No-key fallback. MET Norway allows this pilot use with attribution."""
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            res = await client.get(
                "https://api.met.no/weatherapi/locationforecast/2.0/compact",
                params={"lat": lat, "lon": lon},
                headers={"User-Agent": MET_USER_AGENT},
            )
        if res.status_code >= 400:
            return {}
        series = (res.json().get("properties") or {}).get("timeseries") or []
    except Exception:
        return {}

    try:
        tz = ZoneInfo(timezone_name) if timezone_name else dt_timezone.utc
    except Exception:
        tz = dt_timezone.utc

    grouped: dict[date, dict] = defaultdict(lambda: {"temps": [], "codes": []})
    for item in series:
        raw_time = item.get("time")
        details = ((item.get("data") or {}).get("instant") or {}).get("details") or {}
        temp = details.get("air_temperature")
        if not raw_time or not isinstance(temp, (int, float)):
            continue
        try:
            at = datetime.fromisoformat(raw_time.replace("Z", "+00:00")).astimezone(tz)
        except ValueError:
            continue
        day = at.date()
        if not (start_d <= day <= end_d):
            continue
        grouped[day]["temps"].append(float(temp))
        next_hour = ((item.get("data") or {}).get("next_1_hours") or {})
        symbol = ((next_hour.get("summary") or {}).get("symbol_code") or "")
        if symbol:
            grouped[day]["codes"].append(_symbol_code(symbol))

    out: dict[str, Weather] = {}
    for day, values in grouped.items():
        if not values["temps"]:
            continue
        codes = values["codes"] or [3]
        out[day.isoformat()] = Weather(
            tmax=round(max(values["temps"]), 1),
            tmin=round(min(values["temps"]), 1),
            code=codes[len(codes) // 2],
            precip=None,
        )
    return out


async def fetch_weather(
    lat: float,
    lon: float,
    start: str,
    end: str,
    today: date,
    timezone_name: str | None = None,
) -> dict[str, Weather]:
    start_d = date.fromisoformat(start)
    end_d = date.fromisoformat(end)
    window_end = today + timedelta(days=16)
    if end_d < today or start_d > window_end:
        return {}
    primary = await _fetch_open_meteo(lat, lon, start_d, end_d)
    if primary:
        return primary
    return await _fetch_metno(lat, lon, start_d, end_d, timezone_name)
