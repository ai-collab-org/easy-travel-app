import httpx
import pytest
import respx
from pydantic import ValidationError

from app.config import settings
from app.models import CreatePlanRequest, Day, HotelOffer, ItineraryStop, Plan, RouteLocation
from app.services import routing


def _location(name: str, lat: float, lon: float, *, airport: bool = False):
    return RouteLocation(
        name=name,
        lat=lat,
        lon=lon,
        isAirport=airport,
        osmKey="aeroway" if airport else "tourism",
        osmValue="aerodrome" if airport else "attraction",
    )


def _hotel(lat: float | None = 48.86, lon: float | None = 2.35) -> HotelOffer:
    return HotelOffer(
        offerId="offer-1",
        hotelId="hotel-1",
        name="Hotel",
        lat=lat,
        lon=lon,
        total=200,
        perNight=100,
        nights=2,
        currency="EUR",
        searchedAt="2026-12-13T00:00:00Z",
    )


def _plan(*stops: ItineraryStop) -> Plan:
    return Plan(
        summary="A trip.",
        days=[
            Day(
                date="2027-01-01",
                meals=["Lunch"],
                travelTime="Local travel",
                cost=20,
                sightseeing="Visit the sights.",
                stops=list(stops),
            )
        ],
    )


@pytest.mark.asyncio
async def test_location_search_filters_non_airports_and_normalizes_results(monkeypatch):
    monkeypatch.setattr(settings, "photon_base_url", "https://photon.test")
    routing.location_cache.clear()
    with respx.mock() as mock:
        request = mock.get("https://photon.test/api/").mock(
            return_value=httpx.Response(
                200,
                json={
                    "features": [
                        {
                            "properties": {"name": "Paris", "osm_key": "place"},
                            "geometry": {"coordinates": [2.35, 48.86]},
                        },
                        {
                            "properties": {
                                "name": "Paris Airport",
                                "city": "Paris",
                                "country": "France",
                                "osm_key": "aeroway",
                                "osm_value": "aerodrome",
                            },
                            "geometry": {"coordinates": [2.55, 49.0]},
                        },
                        {
                            "properties": {
                                "name": "Far Airport",
                                "osm_key": "aeroway",
                                "osm_value": "airport",
                            },
                            "geometry": {"coordinates": [13.4, 52.5]},
                        },
                    ]
                },
            )
        )
        results = await routing.search_locations(
            "Paris", airport_only=True, near=(48.86, 2.35)
        )

    assert request.called
    assert len(results) == 1
    assert results[0].name == "Paris Airport"
    assert results[0].is_airport is True
    assert results[0].address == "Paris, France"


@pytest.mark.asyncio
async def test_airport_autocomplete_biases_to_the_selected_destination(monkeypatch):
    seen = []

    async def resolve(query, *, airport_only=False, near=None):
        seen.append((query, airport_only, near))
        if query == "Paris, France":
            return [
                _location("Airport result", 49.0, 2.5, airport=True),
                _location("Paris", 48.86, 2.35),
            ]
        return [_location("Nearby Airport", 49.0, 2.5, airport=True)]

    monkeypatch.setattr(routing, "search_locations", resolve)
    results = await routing.route_location_suggestions(
        "Nearby",
        airport_only=True,
        near=None,
        destination="Paris, France",
    )

    assert results[0]["isAirport"] is True
    assert seen == [
        ("Paris, France", False, None),
        ("Nearby", True, (48.86, 2.35)),
    ]


@pytest.mark.asyncio
async def test_route_uses_osrm_order_and_provider_durations(monkeypatch):
    monkeypatch.setattr(settings, "osrm_base_url", "https://osrm.test")

    async def resolve(_query, **_kwargs):
        names = {
            "Museum, Paris, France": [_location("Museum", 48.87, 2.36)],
            "Garden, Paris, France": [_location("Garden", 48.88, 2.37)],
        }
        return names.get(_query, [])

    monkeypatch.setattr(routing, "search_locations", resolve)
    with respx.mock() as mock:
        route_request = mock.get(
            "https://osrm.test/trip/v1/driving/2.1,48.8;2.36,48.87;2.37,48.88;2.35,48.86"
        ).mock(
            return_value=httpx.Response(
                200,
                json={
                    "code": "Ok",
                    "trips": [
                        {
                            "duration": 3720,
                            "distance": 18400,
                            "geometry": {"coordinates": [[2.1, 48.8], [2.35, 48.86]]},
                        }
                    ],
                    "waypoints": [
                        {"waypoint_index": 0},
                        {"waypoint_index": 2},
                        {"waypoint_index": 1},
                        {"waypoint_index": 3},
                    ],
                },
            )
        )
        plan = _plan(
            ItineraryStop(name="Museum", kind="attraction"),
            ItineraryStop(name="Garden", kind="attraction"),
        )
        await routing.route_plan(
            plan,
            origin=_location("Origin", 48.8, 2.1),
            commute_mode="car",
            destination=(48.86, 2.35),
            destination_name="Paris",
            destination_country="France",
            hotel=_hotel(),
        )

    day = plan.days[0]
    assert day.route_status == "ready"
    assert day.route_duration_seconds == 3720
    assert day.route_distance_meters == 18400
    assert route_request.calls[0].request.url.params["source"] == "first"
    assert route_request.calls[0].request.url.params["destination"] == "last"
    assert [point.name for point in day.route_points] == [
        "Origin",
        "Garden",
        "Museum",
        "Hotel",
    ]
    assert "openstreetmap.org/directions" in day.route_url
    assert day.unmatched_stops == []


@pytest.mark.asyncio
async def test_missing_hotel_coordinates_produces_unavailable_route(monkeypatch):
    async def resolve(_query, **_kwargs):
        return [_location("Museum", 48.87, 2.36)]

    async def unexpected_route(*_args, **_kwargs):
        raise AssertionError("OSRM must not be called without hotel coordinates")

    monkeypatch.setattr(routing, "search_locations", resolve)
    monkeypatch.setattr(routing, "_trip", unexpected_route)
    plan = _plan(ItineraryStop(name="Museum", kind="attraction"))
    await routing.route_plan(
        plan,
        origin=_location("Origin", 48.8, 2.1),
        commute_mode="car",
        destination=(48.86, 2.35),
        destination_name="Paris",
        destination_country="France",
        hotel=_hotel(lat=None, lon=None),
    )

    assert plan.days[0].route_status == "unavailable"
    assert plan.days[0].route_duration_seconds is None
    assert plan.days[0].route_distance_meters is None


def test_fly_then_rent_requires_an_airport_selection():
    request = {
        "place": {"name": "Paris"},
        "start": "2027-01-01",
        "end": "2027-01-02",
        "startLocation": {
            "name": "Paris",
            "lat": 48.86,
            "lon": 2.35,
            "isAirport": False,
        },
        "commuteMode": "fly_then_rent",
        "adults": 1,
        "rooms": 1,
        "purpose": "leisure",
        "nationality": "US",
    }

    with pytest.raises(ValidationError, match="arrival airport"):
        CreatePlanRequest.model_validate(request)

    request["startLocation"]["isAirport"] = True
    assert CreatePlanRequest.model_validate(request).start_location.is_airport


def test_stop_matching_accepts_shared_names_across_languages():
    match = routing._matched_stop(
        "Louvre Museum",
        "attraction",
        [_location("Musée du Louvre", 48.86115, 2.33803)],
        (48.86, 2.35),
    )

    assert match is not None
    assert match.name == "Musée du Louvre"


@pytest.mark.asyncio
async def test_osrm_failure_keeps_route_unavailable_without_synthetic_times(monkeypatch):
    monkeypatch.setattr(settings, "osrm_base_url", "https://osrm.test")

    async def resolve(_query, **_kwargs):
        return [_location("Museum", 48.87, 2.36)]

    monkeypatch.setattr(routing, "search_locations", resolve)
    with respx.mock() as mock:
        mock.get(
            "https://osrm.test/trip/v1/driving/2.1,48.8;2.36,48.87;2.35,48.86"
        ).mock(
            return_value=httpx.Response(
                200,
                json={"code": "NoRoute", "trips": [], "waypoints": []},
            )
        )
        plan = _plan(ItineraryStop(name="Museum", kind="attraction"))
        await routing.route_plan(
            plan,
            origin=_location("Origin", 48.8, 2.1),
            commute_mode="car",
            destination=(48.86, 2.35),
            destination_name="Paris",
            destination_country="France",
            hotel=_hotel(),
        )

    day = plan.days[0]
    assert day.route_status == "unavailable"
    assert day.route_duration_seconds is None
    assert day.route_distance_meters is None
    assert day.route_url is None


@pytest.mark.asyncio
async def test_location_search_falls_back_to_nominatim_when_photon_fails(monkeypatch):
    monkeypatch.setattr(settings, "photon_base_url", "https://photon.test")
    monkeypatch.setattr(settings, "nominatim_base_url", "https://nominatim.test")
    routing.location_cache.clear()
    with respx.mock() as mock:
        mock.get("https://photon.test/api/").mock(
            side_effect=httpx.ConnectError("refused")
        )
        mock.get("https://nominatim.test/search").mock(
            return_value=httpx.Response(
                200,
                json=[
                    {
                        "name": "Kolkata",
                        "lat": "22.5726",
                        "lon": "88.3639",
                        "category": "place",
                        "type": "city",
                        "address": {
                            "city": "Kolkata",
                            "state": "West Bengal",
                            "country": "India",
                        },
                    },
                    {
                        "name": "Kolkata Airport",
                        "lat": "22.6547",
                        "lon": "88.4467",
                        "category": "aeroway",
                        "type": "aerodrome",
                        "address": {
                            "city": "Kolkata",
                            "state": "West Bengal",
                            "country": "India",
                        },
                    },
                ],
            )
        )
        results = await routing.search_locations("Ko")
        airports = await routing.search_locations("Ko", airport_only=True, near=(22.57, 88.36))
    assert [item.name for item in results] == ["Kolkata", "Kolkata Airport"]
    assert results[0].address == "Kolkata, West Bengal, India"
    assert results[1].is_airport is True
    assert [item.name for item in airports] == ["Kolkata Airport"]


@pytest.mark.asyncio
async def test_location_search_returns_more_than_eight_cities(monkeypatch):
    monkeypatch.setattr(settings, "photon_base_url", "https://photon.test")
    routing.location_cache.clear()
    features = [
        {
            "properties": {"name": f"City {index}", "osm_key": "place", "osm_value": "city"},
            "geometry": {"coordinates": [2.3 + index * 0.1, 48.8]},
        }
        for index in range(12)
    ]
    with respx.mock() as mock:
        mock.get("https://photon.test/api/").mock(
            return_value=httpx.Response(200, json={"features": features})
        )
        results = await routing.search_locations("City")
    assert len(results) == 12
