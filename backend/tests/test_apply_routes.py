import asyncio

from app.services.apply_routes import apply_hotel_routes


def base_row():
    return {
        "lat": 48.85,
        "lon": 2.35,
        "place": "Paris",
        "country": "France",
        "hotel": {
            "offerId": "o1",
            "hotelId": "h1",
            "name": "Hotel X",
            "total": 300.0,
            "perNight": 100.0,
            "nights": 3,
            "currency": "USD",
            "searchedAt": "2026-01-01",
        },
        "preferences": {
            "startLocation": {"name": "CDG", "lat": 49.0, "lon": 2.55, "is_airport": True},
            "commuteMode": "car",
        },
        "plan": {
            "summary": "s",
            "days": [
                {
                    "date": "2027-01-01",
                    "meals": [],
                    "travel_time": "x",
                    "cost": 1.0,
                    "sightseeing": "y",
                }
            ],
        },
    }


def test_apply_hotel_routes_without_start_location_marks_unavailable():
    row = base_row()
    row["preferences"] = {}
    plan = asyncio.run(apply_hotel_routes(row))
    assert plan.days[0].route_status == "unavailable"


def test_apply_hotel_routes_runs_route_pass_with_hotel(monkeypatch):
    row = base_row()
    called = {}

    async def fake_route_plan(plan, origin, commute_mode, destination, destination_name, destination_country, hotel, hotel_by_day_id=None):
        called["destination"] = destination
        called["hotel_name"] = hotel.name
        for day in plan.days:
            day.route_status = "ready"

    monkeypatch.setattr("app.services.apply_routes.route_plan", fake_route_plan)
    plan = asyncio.run(apply_hotel_routes(row))
    assert called["destination"] == (row["lat"], row["lon"])
    assert called["hotel_name"] == "Hotel X"
    assert plan.days[0].route_status == "ready"


def test_apply_hotel_routes_passes_day_hotel_map(monkeypatch):
    row = base_row()
    row["hotels"] = [
        row["hotel"],
        {
            "offerId": "o2",
            "hotelId": "h2",
            "name": "Hotel Y",
            "total": 500.0,
            "perNight": 250.0,
            "nights": 2,
            "currency": "USD",
            "searchedAt": "2026-01-01",
            "lat": 26.0,
            "lon": 88.0,
        },
    ]
    row["plan"]["days"][0]["hotelId"] = "o2"
    called = {}

    async def fake_route_plan(plan, origin, commute_mode, destination, destination_name, destination_country, hotel, hotel_by_day_id=None):
        called["hotel_by_day_id"] = hotel_by_day_id
        for day in plan.days:
            day.route_status = "ready"

    monkeypatch.setattr("app.services.apply_routes.route_plan", fake_route_plan)
    plan = asyncio.run(apply_hotel_routes(row))
    mapping = called["hotel_by_day_id"]
    assert mapping is not None
    assert set(mapping) == {"o1", "h1", "o2", "h2"}
    assert mapping["o2"].name == "Hotel Y"
    assert mapping["h2"].name == "Hotel Y"
