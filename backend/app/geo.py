from __future__ import annotations

import httpx


async def search_places(q: str) -> list[dict]:
    params = {"name": q, "count": 8, "language": "en", "format": "json"}
    try:
        async with httpx.AsyncClient(timeout=6) as client:
            res = await client.get(
                "https://geocoding-api.open-meteo.com/v1/search", params=params
            )
        if res.status_code >= 400:
            return []
        data = res.json().get("results") or []
        return [
            {
                "placeId": "",
                "name": row.get("name", ""),
                "address": ", ".join(
                    part for part in (row.get("admin1"), row.get("country")) if part
                ),
                "country": row.get("country"),
                "admin1": row.get("admin1"),
                "lat": row.get("latitude"),
                "lon": row.get("longitude"),
                "timezone": row.get("timezone"),
                "source": "geocode",
            }
            for row in data
            if row.get("latitude") is not None
        ]
    except Exception:
        return []


async def geocode_place(name: str, address: str | None) -> dict | None:
    queries = []
    if address:
        queries.append(f"{name}, {address}")
    queries.append(name)
    for query in dict.fromkeys(queries):
        results = await search_places(query)
        if results:
            return results[0]
    return None
