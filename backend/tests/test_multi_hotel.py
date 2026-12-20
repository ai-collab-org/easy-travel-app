from fastapi.testclient import TestClient

from app import main as main_module
from app.config import settings
from app.main import app
from app.models import HotelOffer, Plan


def client():
    return TestClient(app)


def auth():
    return {"X-Internal-Token": settings.internal_token}


def base_row():
    return {
        "id": "p1",
        "adults": 1,
        "children_ages": [],
        "rooms": 1,
        "currency": "USD",
        "plan": {"summary": "A trip", "days": [{"date": "2026-01-01", "meals": ["Lunch"], "travelTime": "1h", "cost": 10, "sightseeing": "s"}]},
        "hotel": None,
        "hotels": [offer_payload("o1", "Hotel One")],
        "hotel_offers": [
            {"offerId": "o1", "hotelId": "h1", "name": "Hotel One", "total": 100, "perNight": 50, "nights": 1, "currency": "USD", "searchedAt": "2026-01-01T00:00:00Z", "address": "", "roomName": "Room"},
        ],
    }


def offer_payload(offer_id, name):
    return {
        "offerId": offer_id,
        "hotelId": "h-" + offer_id,
        "name": name,
        "address": "",
        "total": 200,
        "perNight": 100,
        "nights": 2,
        "currency": "USD",
        "searchedAt": "2026-01-01T00:00:00Z",
        "lat": 1.0,
        "lon": 1.0,
    }


async def fake_prebook(offer_id, currency):
    return {"total": 200, "prebookId": "PB1", "verifiedAt": "2026-01-01T00:00:00Z", "priceDifferencePercent": None}


async def fake_get_plan(plan_id):
    return base_row()


async def fake_update_hotels(plan_id, hotels):
    base_row()["hotels"] = hotels
    return {"id": plan_id}


async def fake_update_hotel(plan_id, hotel):
    return {"id": plan_id}


async def fake_update_plan(plan_id, plan):
    return {"id": plan_id}


async def fake_apply_hotel_routes(row, hotel=None):
    return Plan.model_validate(row["plan"])


def test_select_hotel_adds_a_second_hotel(monkeypatch):
    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    monkeypatch.setattr(main_module, "prebook", fake_prebook)
    monkeypatch.setattr(main_module.repo, "update_hotels", fake_update_hotels)
    monkeypatch.setattr(main_module.repo, "update_hotel", fake_update_hotel)
    monkeypatch.setattr(main_module.repo, "update_plan", fake_update_plan)
    monkeypatch.setattr(main_module, "apply_hotel_routes", fake_apply_hotel_routes)
    async def fake_hotel_coordinates(hotel_id):
        return ("", None, None)
    monkeypatch.setattr(main_module, "hotel_coordinates", fake_hotel_coordinates)

    res = client().post(
        "/api/v1/plans/p1/hotel",
        json=offer_payload("o2", "Hotel Two"),
        headers=auth(),
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert [h["offerId"] for h in body["hotels"]] == ["o1", "o2"]
    assert body["hotel"]["offerId"] == "o1"


def test_select_hotel_replaces_existing_snapshot(monkeypatch):
    row = base_row()

    async def fake_get_plan(plan_id):
        return row

    async def fake_prebook(offer_id, currency):
        return {"total": 250, "prebookId": "PB2", "verifiedAt": "2026-01-02T00:00:00Z", "priceDifferencePercent": None}

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    monkeypatch.setattr(main_module, "prebook", fake_prebook)
    monkeypatch.setattr(main_module.repo, "update_hotels", fake_update_hotels)
    monkeypatch.setattr(main_module.repo, "update_hotel", fake_update_hotel)
    monkeypatch.setattr(main_module.repo, "update_plan", fake_update_plan)
    monkeypatch.setattr(main_module, "apply_hotel_routes", fake_apply_hotel_routes)
    async def fake_hotel_coordinates(hotel_id):
        return ("", None, None)
    monkeypatch.setattr(main_module, "hotel_coordinates", fake_hotel_coordinates)

    res = client().post(
        "/api/v1/plans/p1/hotel",
        json=offer_payload("o1", "Hotel One"),
        headers=auth(),
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert len(body["hotels"]) == 1
    assert body["hotels"][0]["offerId"] == "o1"
    assert body["hotels"][0]["total"] == 250


def day_hotel_row():
    row = base_row()
    row["hotel"] = offer_payload("o1", "Hotel One")
    row["hotels"] = [offer_payload("o1", "Hotel One")]
    row["hotel_offers"] = [
        row["hotel"],
        offer_payload("offer-long-2", "Hotel Two") | {"hotelId": "lp-two"},
    ]
    row["plan"]["days"] = [
        {"date": "2026-01-01", "meals": ["Lunch"], "travelTime": "1h", "cost": 10, "sightseeing": "s", "hotelId": "h-o1"},
        {"date": "2026-01-02", "meals": ["Lunch"], "travelTime": "1h", "cost": 10, "sightseeing": "s"},
    ]
    return row


def test_day_hotel_updates_by_hotel_id_alias_and_recomputes(monkeypatch):
    row = day_hotel_row()
    saved = {}

    async def fake_get_plan(plan_id):
        return row

    async def fake_update_plan(plan_id, plan):
        saved["plan"] = plan
        return {"id": plan_id, "plan": plan}

    async def fake_apply(row_arg, hotel=None):
        assert hotel is not None and hotel["offerId"] == "o1"
        plan = Plan.model_validate(row_arg["plan"])
        for day in plan.days:
            day.route_status = "ready"
        return plan

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    monkeypatch.setattr(main_module.repo, "update_plan", fake_update_plan)
    monkeypatch.setattr(main_module, "apply_hotel_routes", fake_apply)

    res = client().post(
        "/api/v1/plans/p1/day-hotel",
        json={"date": "2026-01-02", "hotelId": "lp-two"},
        headers=auth(),
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["plan"]["days"][1]["hotelId"] == "lp-two"
    assert all(day["routeStatus"] == "ready" for day in saved["plan"]["days"])


def test_day_hotel_rejects_unknown_date_and_hotel(monkeypatch):
    row = day_hotel_row()

    async def fake_get_plan(plan_id):
        return row

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)

    res = client().post(
        "/api/v1/plans/p1/day-hotel",
        json={"date": "2026-02-02", "hotelId": "lp-two"},
        headers=auth(),
    )
    assert res.status_code == 400
    res = client().post(
        "/api/v1/plans/p1/day-hotel",
        json={"date": "2026-01-02", "hotelId": "not-a-hotel"},
        headers=auth(),
    )
    assert res.status_code == 400


def test_day_hotel_clear_and_route_failure_keeps_assignment(monkeypatch):
    row = day_hotel_row()
    saved = {}

    async def fake_get_plan(plan_id):
        return row

    async def fake_update_plan(plan_id, plan):
        saved["plan"] = plan
        return {"id": plan_id, "plan": plan}

    async def failing_apply(row_arg, hotel=None):
        raise RuntimeError("routing down")

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    monkeypatch.setattr(main_module.repo, "update_plan", fake_update_plan)
    monkeypatch.setattr(main_module, "apply_hotel_routes", failing_apply)

    res = client().post(
        "/api/v1/plans/p1/day-hotel",
        json={"date": "2026-01-01", "hotelId": "offer-long-2"},
        headers=auth(),
    )
    assert res.status_code == 200, res.text
    assert res.json()["plan"]["days"][0]["hotelId"] == "offer-long-2"

    res = client().post(
        "/api/v1/plans/p1/day-hotel",
        json={"date": "2026-01-01", "hotelId": None},
        headers=auth(),
    )
    assert res.status_code == 200, res.text
    assert res.json()["plan"]["days"][0].get("hotelId") is None
