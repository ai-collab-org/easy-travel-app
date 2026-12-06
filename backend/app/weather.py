from __future__ import annotations

from datetime import date, timedelta
import httpx
from .models import Weather


async def fetch_weather(
    lat: float, lon: float, start: str, end: str, today: date
) -> dict[str, Weather]:
    start_d = date.fromisoformat(start)
    end_d = date.fromisoformat(end)
    window_end = today + timedelta(days=16)
    if end_d < today or start_d > window_end:
        return {}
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
                d = date.fromisoformat(day)
            except ValueError:
                continue
            if start_d <= d <= end_d:
                out[day] = Weather(
                    tmax=daily["temperature_2m_max"][i],
                    tmin=daily["temperature_2m_min"][i],
                    code=daily["weather_code"][i],
                    precip=(daily.get("precipitation_probability_max") or [None] * len(dates))[i],
                )
        return out
    except Exception:
        return {}
