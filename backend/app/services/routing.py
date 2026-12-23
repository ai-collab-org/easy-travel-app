from __future__ import annotations

import asyncio
import math
import re
from urllib.parse import quote

import httpx
from cachetools import TTLCache
from fastapi import HTTPException

from app.config import settings
from app.models import HotelOffer, ItineraryStop, Plan, RouteLocation, RoutePoint

location_cache: TTLCache = TTLCache(maxsize=256, ttl=300)

AIRPORT_VALUES = {"aerodrome", "airport"}
MAX_STOP_DISTANCE_KM = 100
MAX_AIRPORT_DISTANCE_KM = 250
GENERIC_PLACE_WORDS = {
    "attraction",
    "cafe",
    "centre",
    "center",
    "museum",
    "restaurant",
    "the",
    "tower",
    "tour",
}


class RouteProviderError(Exception):
    pass


def _distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371
    lat_delta = math.radians(lat2 - lat1)
    lon_delta = math.radians(lon2 - lon1)
    value = (
        math.sin(lat_delta / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(lon_delta / 2) ** 2
    )
    return 2 * radius * math.asin(min(1, math.sqrt(value)))


def _airport(properties: dict) -> bool:
    return (
        str(properties.get("osm_key") or "").lower() == "aeroway"
        and str(properties.get("osm_value") or "").lower() in AIRPORT_VALUES
    )


def _route_location(feature: dict) -> RouteLocation | None:
    properties = feature.get("properties") or {}
    geometry = feature.get("geometry") or {}
    if not isinstance(properties, dict) or not isinstance(geometry, dict):
        return None
    coordinates = geometry.get("coordinates")
    name = properties.get("name")
    if (
        not isinstance(name, str)
        or not name.strip()
        or not isinstance(coordinates, list)
        or len(coordinates) < 2
    ):
        return None
    try:
        lon, lat = float(coordinates[0]), float(coordinates[1])
        if (
            not math.isfinite(lat)
            or not math.isfinite(lon)
            or not -90 <= lat <= 90
            or not -180 <= lon <= 180
        ):
            return None
        return RouteLocation(
            name=name.strip(),
            address=", ".join(
                str(properties[key]).strip()
                for key in ("street", "housenumber", "city", "state", "country")
                if properties.get(key)
            ),
            lat=lat,
            lon=lon,
            isAirport=_airport(properties),
            osmKey=properties.get("osm_key"),
            osmValue=properties.get("osm_value"),
        )
    except (TypeError, ValueError):
        return None


def _filter_locations(
    locations: list[RouteLocation],
    *,
    airport_only: bool,
    near: tuple[float, float] | None,
) -> list[RouteLocation]:
    results: list[RouteLocation] = []
    seen: set[tuple[str, float, float]] = set()
    for location in locations:
        if airport_only and not location.is_airport:
            continue
        if (
            airport_only
            and near
            and _distance_km(near[0], near[1], location.lat, location.lon)
            > MAX_AIRPORT_DISTANCE_KM
        ):
            continue
        key = (location.name.casefold(), location.lat, location.lon)
        if key in seen:
            continue
        seen.add(key)
        results.append(location)
        if len(results) == 8:
            break
    return results


async def _photon_locations(
    query: str,
    *,
    near: tuple[float, float] | None,
) -> list[RouteLocation]:
    cleaned = query.strip()
    if len(cleaned) < 2:
        return []
    cache_key = (
        cleaned.casefold(),
        airport_only,
        round(near[0], 3) if near else None,
        round(near[1], 3) if near else None,
        settings.geocoding_provider,
    )
    if cache_key in location_cache:
        return location_cache[cache_key]

    try:
        if settings.geocoding_provider == "nominatim":
            # Nominatim Search
            params: dict[str, str | int | float] = {
                "q": cleaned,
                "format": "json",
                "addressdetails": 1,
                "limit": 20,
                "accept-language": "en",
            }
            # Nominatim doesn't have a 'near' parameter like Photon, but we can use 'viewbox' or filter later.
            # For simplicity and consistency with Photon's 'near' behavior, we filter by distance after fetching.
            async with httpx.AsyncClient(timeout=10) as client:
                response = await client.get(
                    f"{settings.nominatim_base_url}/search",
                    params=params,
                    headers={"User-Agent": "Travio travel planner (contact: support@travio.app)"},
                )
            
            if response.status_code >= 400:
                raise RouteProviderError("Nominatim search is unavailable.")
            
            data = response.json()
            results: list[RouteLocation] = []
            for item in data:
                # Map Nominatim format to RouteLocation
                # Nominatim provides lat/lon as strings.
                try:
                    # Check airport status via 'class' or 'type'
                    # Nominatim classes: 'aerodrome', 'aeroway' etc.
                    is_airport = any(val in AIRPORT_VALUES for val in item.get("class", "").split(","))
                    
                    loc = RouteLocation(
                        name=item.get("display_name", "").split(",")[0].strip(),
                        address=item.get("display_name", ""),
                        lat=float(item["lat"]),
                        lon=float(item["lon"]),
                        isAirport=is_airport,
                        osmKey=None, # Nominatim doesn't return these in basic search
                        osmValue=None,
                    )
                    
                    if airport_only and not loc.isAirport:
                        continue
                    if airport_only and near and _distance_km(near[0], near[1], loc.lat, loc.lon) > MAX_AIRPORT_DISTANCE_KM:
                        continue
                        
                    results.append(loc)
                except (KeyError, ValueError):
                    continue
            
            final_results = results[:8]

        else:
            # Existing Photon Search
            params: dict[str, str | int | float] = {"q": cleaned, "limit": 20}
            if near:
                params.update({"lat": near[0], "lon": near[1]})
            async with httpx.AsyncClient(timeout=8) as client:
                response = await client.get(
                    f"{settings.photon_base_url}/api/",
                    params=params,
                    headers={"User-Agent": "Travio travel planner"},
                )
            
            if response.status_code >= 400:
                raise RouteProviderError("Photon search is unavailable.")
            
            features = response.json().get("features") or []
            results: list[RouteLocation] = []
            seen: set[tuple[str, float, float]] = set()
            for feature in features:
                if not isinstance(feature, dict):
                    continue
                properties = feature.get("properties") or {}
                if airport_only and not _airport(properties):
                    continue
                location = _route_location(feature)
                if not location:
                    continue
                if airport_only and near and _distance_km(near[0], near[1], location.lat, location.lon) > MAX_AIRPORT_DISTANCE_KM:
                    continue
                key = (location.name.casefold(), location.lat, location.lon)
                if key in seen:
                    continue
                seen.add(key)
                results.append(location)
                if len(results) == 8:
                    break
            final_results = results

    except httpx.TimeoutException as exc:
        raise RouteProviderError("Location search timed out.") from exc
    except httpx.RequestError as exc:
        raise RouteProviderError("Location search is unavailable.") from exc

    location_cache[cache_key] = final_results
    return final_results


def _matched_stop(
    name: str,
    kind: str,
    candidates: list[RouteLocation],
    destination: tuple[float, float],
) -> RoutePoint | None:
    normalized_name = name.casefold().strip()
    query_words = {
        word
        for word in re.findall(r"[^\W_]+", normalized_name, flags=re.UNICODE)
        if len(word) > 2 and word not in GENERIC_PLACE_WORDS
    }

    def match_score(candidate: RouteLocation) -> int:
        candidate_name = candidate.name.casefold()
        if candidate_name == normalized_name:
            return max(1, len(query_words))
        candidate_words = set(
            re.findall(r"[^\W_]+", candidate_name, flags=re.UNICODE)
        )
        return len(query_words & candidate_words)

    matches = [item for item in candidates if match_score(item) > 0]
    matches = [
        item
        for item in matches
        if _distance_km(destination[0], destination[1], item.lat, item.lon)
        <= MAX_STOP_DISTANCE_KM
    ]
    if not matches:
        return None
    selected = min(
        matches,
        key=lambda item: (
            -match_score(item),
            _distance_km(destination[0], destination[1], item.lat, item.lon),
        ),
    )
    return RoutePoint(name=selected.name, kind=kind, lat=selected.lat, lon=selected.lon)


async def _trip(
    points: list[RoutePoint],
    *,
    roundtrip: bool,
) -> tuple[float, float, list[list[float]], list[int]]:
    coordinates = ";".join(f"{point.lon},{point.lat}" for point in points)
    params: dict[str, str] = {
        "overview": "full",
        "geometries": "geojson",
        "steps": "false",
        "roundtrip": "true" if roundtrip else "false",
        "source": "first",
    }
    if not roundtrip:
        params["destination"] = "last"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get(
                f"{settings.osrm_base_url}/trip/v1/driving/{coordinates}",
                params=params,
                headers={"User-Agent": "Travio travel planner"},
            )
    except httpx.TimeoutException as exc:
        raise RouteProviderError("Route calculation timed out.") from exc
    except httpx.RequestError as exc:
        raise RouteProviderError("Route calculation is unavailable.") from exc

    if response.status_code >= 400:
        raise RouteProviderError("Route calculation is unavailable.")
    try:
        payload = response.json()
    except ValueError as exc:
        raise RouteProviderError("Route calculation returned an invalid response.") from exc
    if not isinstance(payload, dict):
        raise RouteProviderError("Route calculation returned an invalid response.")
    trips = payload.get("trips") or []
    waypoints = payload.get("waypoints") or []
    if payload.get("code") != "Ok" or not trips or len(waypoints) != len(points):
        raise RouteProviderError("No road route was found for these locations.")

    trip = trips[0]
    duration = trip.get("duration")
    distance = trip.get("distance")
    geometry = (trip.get("geometry") or {}).get("coordinates")
    if (
        not isinstance(duration, (int, float))
        or not math.isfinite(duration)
        or duration < 0
        or not isinstance(distance, (int, float))
        or not math.isfinite(distance)
        or distance < 0
        or not isinstance(geometry, list)
        or len(geometry) < 2
        or any(
            not isinstance(coordinate, list)
            or len(coordinate) < 2
            or any(
                not isinstance(value, (int, float)) or not math.isfinite(value)
                for value in coordinate[:2]
            )
            for coordinate in geometry
        )
    ):
        raise RouteProviderError("Route calculation returned incomplete route data.")

    try:
        order = [int(waypoint["waypoint_index"]) for waypoint in waypoints]
    except (KeyError, TypeError, ValueError) as exc:
        raise RouteProviderError("Route calculation returned an invalid stop order.") from exc
    if sorted(order) != list(range(len(points))):
        raise RouteProviderError("Route calculation returned an invalid stop order.")

    return (
        float(duration),
        float(distance),
        geometry,
        order,
    )


def _directions_url(points: list[RoutePoint], roundtrip: bool) -> str:
    route_points = list(points)
    if roundtrip and route_points:
        route_points.append(route_points[0])
    route = ";".join(f"{point.lat:.6f},{point.lon:.6f}" for point in route_points)
    return (
        "https://www.openstreetmap.org/directions"
        f"?engine=fossgis_osrm_car&route={quote(route, safe='')}"
    )


async def route_plan(
    plan: Plan,
    *,
    origin: RouteLocation,
    commute_mode: str,
    destination: tuple[float, float],
    destination_name: str,
    destination_country: str | None,
    hotel: HotelOffer,
    hotel_by_day_id: dict[str, HotelOffer] | None = None,
) -> Plan:
    for index, day in enumerate(plan.days):
        day.commute_type = "car"

        # A day may belong to a specific selected hotel (split stays).
        day_hotel = hotel
        day_hotel_id = day.hotel_id if not isinstance(day, dict) else (
            day.get("hotelId") or day.get("hotel_id")
        )
        if day_hotel_id is not None and hotel_by_day_id is not None:
            day_hotel = hotel_by_day_id.get(day_hotel_id, hotel)
        day_hotel_point = (
            RoutePoint(name=day_hotel.name, kind="hotel", lat=day_hotel.lat, lon=day_hotel.lon)
            if day_hotel is not None and day_hotel.lat is not None and day_hotel.lon is not None
            else None
        )

        async def resolve_stop(stop: ItineraryStop) -> RoutePoint | None:
            context = ", ".join(
                part for part in (destination_name, destination_country) if part
            )
            query = f"{stop.name}, {context}" if context else stop.name
            candidates = await search_locations(query, near=destination)
            return _matched_stop(stop.name, stop.kind, candidates, destination)

        try:
            resolved_stops = await asyncio.gather(
                *(resolve_stop(stop) for stop in day.stops)
            )
        except RouteProviderError as exc:
            day.route_status = "unavailable"
            day.route_message = str(exc)
            day.unmatched_stops = [stop.name for stop in day.stops]
            day.route_points = []
            continue

        matched = [
            point for point in resolved_stops if point is not None
        ]
        unmatched = [
            stop.name
            for stop, point in zip(day.stops, resolved_stops)
            if point is None
        ]
        day.unmatched_stops = unmatched
        if day_hotel_point is None:
            day.route_status = "unavailable"
            day.route_message = "The selected hotel has no provider location coordinates."
            day.route_points = matched
            continue
        if index > 0 and not matched:
            day.route_status = "no_stops"
            day.route_message = "No itinerary stops could be located for this day."
            day.route_points = [day_hotel_point]
            continue

        is_first_day = index == 0
        is_last_day = index == len(plan.days) - 1
        if is_first_day:
            start_point = RoutePoint(
                name=origin.name,
                kind="airport" if commute_mode == "fly_then_rent" else "origin",
                lat=origin.lat,
                lon=origin.lon,
            )
            points = [start_point, *matched, day_hotel_point]
        else:
            points = [day_hotel_point, *matched]
        
        # On the last day, the trip should end back at the origin instead of the hotel
        if is_last_day:
            # Replace day_hotel_point at the end with origin if it was a roundtrip, 
            # or just append origin if it was a one-way day.
            # But currently, points = [day_hotel_point, *matched] for non-first days.
            # We want: Hotel -> Stops -> Origin
            end_point = RoutePoint(
                name=origin.name,
                kind="airport" if commute_mode == "fly_then_rent" else "origin",
                lat=origin.lat,
                lon=origin.lon,
            )
            points = [day_hotel_point, *matched, end_point]
            roundtrip = False
        else:
            roundtrip = not is_first_day

        try:
            duration, distance, geometry, order = await _trip(
                points, roundtrip=roundtrip
            )
        except RouteProviderError as exc:
            day.route_status = "unavailable"
            day.route_message = str(exc)
            day.route_points = points
            day.route_duration_seconds = None
            day.route_distance_meters = None
            day.route_geometry = None
            day.route_url = None
            continue

        ordered_points = [point for _, point in sorted(zip(order, points), key=lambda pair: pair[0])]
        if roundtrip:
            ordered_points.append(ordered_points[0])
        day.route_status = "ready"
        day.route_message = None
        day.route_points = ordered_points
        day.route_duration_seconds = round(duration)
        day.route_distance_meters = distance
        day.route_geometry = geometry
        day.route_url = _directions_url(ordered_points, roundtrip=False)


async def route_location_suggestions(
    query: str,
    *,
    airport_only: bool,
    near: tuple[float, float] | None,
    destination: str = "",
) -> list[dict]:
    if airport_only and near is None:
        destination_query = destination.strip()
        if len(destination_query) < 2:
            raise HTTPException(400, "Choose a destination before searching airports.")
        try:
            destinations = await search_locations(destination_query)
        except RouteProviderError as exc:
            status = 504 if "timed out" in str(exc).lower() else 502
            raise HTTPException(status, str(exc)) from exc
        if not destinations:
            raise HTTPException(422, "Could not locate the destination to find nearby airports.")
        destination_location = next(
            (location for location in destinations if not location.is_airport),
            destinations[0],
        )
        near = (destination_location.lat, destination_location.lon)
    
    # If query is empty and we are in airport-only mode with a location, 
    # fetch nearest airports automatically.
    if not query.strip() and airport_only and near:
        try:
            # Use a generic query like "airport" or just search by proximity if Photon supports it.
            # Since Photon requires a 'q', we use "airport" to get general airport results 
            # and then filter by the 50-mile (approx 80km) radius.
            locations = await search_locations(
                "airport", airport_only=True, near=near
            )
        except RouteProviderError as exc:
            status = 504 if "timed out" in str(exc).lower() else 502
            raise HTTPException(status, str(exc)) from exc
    else:
        try:
            locations = await search_locations(
                query, airport_only=airport_only, near=near
            )
        except RouteProviderError as exc:
            status = 504 if "timed out" in str(exc).lower() else 502
            raise HTTPException(status, str(exc)) from exc
            
    return [location.model_dump(by_alias=True) for location in locations]
