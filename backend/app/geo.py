from __future__ import annotations

import math

import httpx
from cachetools import TTLCache
from fastapi import HTTPException

from .config import settings

GEOAPIFY_BASE_URL = "https://api.geoapify.com"
GEOAPIFY_LIMIT = 8
_place_cache: TTLCache = TTLCache(maxsize=512, ttl=300)


def _airport(properties: dict) -> bool:
    categories = properties.get("categories")
    if isinstance(categories, list) and any(
        isinstance(category, str)
        and (category == "airport" or category.startswith("airport."))
        for category in categories
    ):
        return True
    datasource = properties.get("datasource")
    raw = datasource.get("raw") if isinstance(datasource, dict) else None
    return isinstance(raw, dict) and (
        raw.get("amenity") == "airport"
        or raw.get("aeroway") in {"aerodrome", "airport"}
    )


def _normalize_result(
    result: dict,
    *,
    feature: dict | None = None,
    airport_only: bool = False,
) -> dict | None:
    properties = feature.get("properties") if isinstance(feature, dict) else result
    properties = properties if isinstance(properties, dict) else {}
    geometry = feature.get("geometry") if isinstance(feature, dict) else None
    coordinates = geometry.get("coordinates") if isinstance(geometry, dict) else None
    latitude = properties.get("lat")
    longitude = properties.get("lon")
    if isinstance(coordinates, (list, tuple)) and len(coordinates) >= 2:
        latitude = latitude if latitude is not None else coordinates[1]
        longitude = longitude if longitude is not None else coordinates[0]
    try:
        lat = float(latitude)
        lon = float(longitude)
    except (TypeError, ValueError, IndexError):
        return None
    if not (
        math.isfinite(lat)
        and math.isfinite(lon)
        and -90 <= lat <= 90
        and -180 <= lon <= 180
    ):
        return None

    is_airport = _airport(properties)
    name = str(
        properties.get("name")
        or properties.get("address_line1")
        or properties.get("city")
        or properties.get("formatted")
        or ""
    ).strip()[:160]
    if not name or (airport_only and not is_airport):
        return None
    address = str(
        properties.get("formatted")
        or properties.get("address_line2")
        or ", ".join(
            str(value).strip()
            for value in (
                properties.get("state"),
                properties.get("country"),
            )
            if value
        )
    ).strip()[:320]
    datasource = properties.get("datasource")
    raw = datasource.get("raw") if isinstance(datasource, dict) else None
    raw = raw if isinstance(raw, dict) else {}
    osm_key = (
        "aeroway"
        if raw.get("aeroway")
        else "amenity"
        if raw.get("amenity")
        else None
    )
    osm_value = raw.get(osm_key) if osm_key else None
    timezone = properties.get("timezone")
    if isinstance(timezone, dict):
        timezone = timezone.get("name")
    return {
        "placeId": "",
        "name": name,
        "address": address,
        "country": properties.get("country"),
        "admin1": properties.get("state"),
        "lat": lat,
        "lon": lon,
        "timezone": timezone if isinstance(timezone, str) else None,
        "source": "geoapify",
        "isAirport": is_airport,
        "osmKey": osm_key,
        "osmValue": osm_value,
    }


async def _request(path: str, params: dict[str, str | int]) -> dict:
    if not settings.geoapify_api_key:
        raise HTTPException(
            503,
            "Geoapify location search is not configured. Set GEOAPIFY_API_KEY in backend/.env.",
        )
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            response = await client.get(
                f"{GEOAPIFY_BASE_URL}{path}",
                params={**params, "apiKey": settings.geoapify_api_key},
                headers={"User-Agent": "Travio location autocomplete"},
            )
    except httpx.TimeoutException:
        raise HTTPException(504, "Geoapify location search timed out.") from None
    except httpx.RequestError:
        raise HTTPException(502, "Geoapify location search is unavailable.") from None
    if response.status_code == 429:
        raise HTTPException(429, "Geoapify is rate-limiting location searches. Try again shortly.")
    if response.status_code in (401, 403):
        raise HTTPException(503, "Geoapify rejected the configured API key.")
    if response.status_code >= 400:
        raise HTTPException(502, "Geoapify location search failed.")
    try:
        data = response.json()
    except ValueError:
        raise HTTPException(502, "Geoapify returned an invalid location response.") from None
    if not isinstance(data, dict):
        raise HTTPException(502, "Geoapify returned an invalid location response.")
    return data


async def search_places(
    q: str,
    *,
    near: tuple[float, float] | None = None,
    city_only: bool = False,
    airport_only: bool = False,
) -> list[dict]:
    query = q.strip()
    if len(query) < 2 and not (airport_only and not query and near):
        return []
    if airport_only and not near:
        raise HTTPException(400, "Choose a destination before searching for airports.")

    cache_key = (
        query.casefold(),
        near,
        city_only,
        airport_only,
    )
    cached = _place_cache.get(cache_key)
    if cached is not None:
        return [dict(item) for item in cached]

    if airport_only:
        params: dict[str, str | int] = {
            "categories": "airport",
            "limit": GEOAPIFY_LIMIT,
            "bias": f"proximity:{near[1]},{near[0]}",
        }
        if query:
            params["name"] = query
        data = await _request("/v2/places", params)
        features = data.get("features")
        if not isinstance(features, list):
            raise HTTPException(502, "Geoapify returned an invalid places response.")
        results = [
            place
            for place in (
                _normalize_result(feature, feature=feature, airport_only=True)
                for feature in features
                if isinstance(feature, dict)
            )
            if place is not None
        ]
    else:
        params = {
            "text": query,
            "format": "json",
            "limit": GEOAPIFY_LIMIT,
            "lang": "en",
        }
        if city_only:
            params["type"] = "city"
        if near:
            params["bias"] = f"proximity:{near[1]},{near[0]}"
        data = await _request("/v1/geocode/autocomplete", params)
        items = data.get("results")
        if not isinstance(items, list):
            raise HTTPException(502, "Geoapify returned an invalid autocomplete response.")
        results = [
            place
            for place in (
                _normalize_result(item)
                for item in items
                if isinstance(item, dict)
            )
            if place is not None
        ]

    deduplicated: list[dict] = []
    seen: set[tuple[str, float, float]] = set()
    for item in results:
        key = (item["name"].casefold(), item["lat"], item["lon"])
        if key in seen:
            continue
        seen.add(key)
        deduplicated.append(item)
        if len(deduplicated) >= GEOAPIFY_LIMIT:
            break
    _place_cache[cache_key] = deduplicated
    return [dict(item) for item in deduplicated]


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
