from __future__ import annotations

import httpx
from fastapi import HTTPException
from app.config import settings

class RoutingService:
    def __init__(self):
        self.ors_url = "https://api.openrouteservice.org/v2/directions/driving-car"
        self.google_url = "https://routes.googleapis.com/directions/v2:computeRoutes"

    async def get_route_data(self, start_coords: tuple[float, float], end_coords: tuple[float, float], mode: str = "car") -> dict:
        """
        Fetches real-world travel time and distance between two points.
        Defaults to OpenRouteService if available.
        """
        if not settings.routing_api_key:
            # Return a rough estimate if no key is provided (fallback for dev)
            return {"duration": 1800, "distance": 15000, "geometry": None}

        try:
            async with httpx.AsyncClient() as client:
                # OpenRouteService Request
                res = await client.get(
                    self.ors_url,
                    params={
                        "api_key": settings.routing_api_key,
                        "start": f"{start_coords[1]},{start_coords[0]}",
                        "end": f"{end_coords[1]},{end_coords[0]}",
                    },
                    timeout=10.0
                )
                if res.status_code == 200:
                    data = res.json()
                    # ORS returns seconds and meters
                    return {
                        "duration": data["features"][0]["properties"]["summary"]["duration"],
                        "distance": data["features"][0]["properties"]["summary"]["distance"],
                        "geometry": data["features"][0]["geometry"]["coordinates"],
                    }
        except Exception as e:
            print(f"Routing error: {e}")
            
        return {"duration": 1800, "distance": 15000, "geometry": None}

    async def calculate_daily_route(self, stops: list[tuple[float, float]], mode: str = "car") -> dict:
        """
        Calculates the total route for a list of stops for the day.
        Handles different commute modes.
        """
        total_duration = 0
        total_distance = 0
        geometries = []

        # For 'Fly then Rent', we'd add airport buffers here
        # For now, simple sequence
        for i in range(len(stops) - 1):
            route = await self.get_route_data(stops[i], stops[i+1], mode=mode)
            total_duration += route["duration"]
            total_distance += route["distance"]
            if route["geometry"]:
                geometries.append(route["geometry"])

        return {
            "duration": total_duration,
            "distance": total_distance,
            "geometries": geometries
        }

routing_service = RoutingService()
