from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import main as main_module
from app.config import settings
from app.main import app


def client():
    return TestClient(app)


def auth():
    return {"X-Internal-Token": settings.internal_token}


def test_refine_requires_internal_token():
    res = client().post("/api/v1/plans/p1/refine", json={"message": "hi"})
    assert res.status_code == 401


def test_refine_rejects_overlong_message():
    res = client().post(
        "/api/v1/plans/p1/refine",
        json={"message": "x" * 501},
        headers=auth(),
    )
    assert res.status_code == 422


def test_refine_unknown_plan(monkeypatch):
    async def fake_get_plan(plan_id):
        raise HTTPException(status_code=404, detail="Plan not found.")

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    res = client().post(
        "/api/v1/plans/p1/refine",
        json={"message": "hi"},
        headers=auth(),
    )
    assert res.status_code == 404


def test_refine_success_records_transcript(monkeypatch):
    base_row = {
        "id": "p1",
        "place": "Paris",
        "country": "France",
        "place_id": "p1",
        "lat": 48.85,
        "lon": 2.35,
        "timezone": None,
        "start_date": "2027-01-01",
        "end_date": "2027-01-03",
        "adults": 2,
        "children_ages": [],
        "rooms": 1,
        "purpose": "leisure",
        "nationality": "US",
        "currency": "USD",
        "budget_min": None,
        "budget_max": None,
        "preferences": {
            "interests": ["food"],
            "pace": "balanced",
            "commuteMode": "car",
            "startLocation": {"name": "CDG", "lat": 49.0, "lon": 2.55, "is_airport": True},
        },
        "plan": {"summary": "Old plan"},
    }

    async def fake_get_plan(plan_id):
        return base_row

    async def fake_run_agent(req, refinement_target=None):
        assert req.refinement == "make day 2 more relaxed"
        assert refinement_target["id"] == "p1"
        row = dict(base_row)
        row["id"] = "new-id"
        row["plan"] = {"summary": "New plan"}
        return row

    recorded = {}

    async def fake_set_chat(plan_id, chat):
        recorded["plan_id"] = plan_id
        recorded["chat"] = chat
        return {}

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    monkeypatch.setattr("app.refine.run_agent", fake_run_agent)
    monkeypatch.setattr(main_module.repo, "set_chat", fake_set_chat)

    res = client().post(
        "/api/v1/plans/p1/refine",
        json={"message": "make day 2 more relaxed"},
        headers=auth(),
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["id"] == "new-id"
    assert recorded["plan_id"] == "new-id"
    assert recorded["chat"][0] == {"role": "user", "text": "make day 2 more relaxed"}
    assert recorded["chat"][1]["role"] == "assistant"
    assert recorded["chat"][1]["planId"] == "new-id"
    assert "New plan" in recorded["chat"][1]["text"]
    assert body["plan"]["chat"] == recorded["chat"]


def test_refine_success_summarises_new_additional_place_hotels(monkeypatch):
    base_row = {
        "id": "p1",
        "place": "Siliguri",
        "country": "India",
        "place_id": "p1",
        "lat": 26.72,
        "lon": 88.42,
        "timezone": None,
        "start_date": "2027-01-01",
        "end_date": "2027-01-03",
        "adults": 2,
        "children_ages": [],
        "rooms": 1,
        "purpose": "leisure",
        "nationality": "IN",
        "currency": "INR",
        "budget_min": None,
        "budget_max": None,
        "preferences": {
            "interests": [],
            "pace": "balanced",
            "commuteMode": "car",
            "startLocation": {"name": "Kolkata", "lat": 22.57, "lon": 88.36},
        },
        "hotel": None,
        "hotels": [],
        "hotel_offers": [
            {
                "offerId": "o1",
                "hotelId": "h1",
                "name": "Siliguri Stay",
                "place": "Siliguri",
                "total": 4000,
                "perNight": 2000,
                "nights": 2,
                "currency": "INR",
                "searchedAt": "2026-01-01T00:00:00Z",
            }
        ],
        "plan": {"summary": "Old plan"},
    }

    async def fake_get_plan(plan_id):
        return base_row

    async def fake_run_agent(req, refinement_target=None):
        row = dict(base_row)
        row["id"] = "new-id"
        row["plan"] = {"summary": "New plan"}
        row["hotel_offers"] = list(base_row["hotel_offers"]) + [
            {
                "offerId": "o2",
                "hotelId": "h2",
                "name": "Le Roi Digha",
                "place": "Digha",
                "total": 5000,
                "perNight": 2500,
                "nights": 2,
                "currency": "INR",
                "searchedAt": "2026-01-02T00:00:00Z",
            }
        ]
        return row

    recorded = {}

    async def fake_set_chat(plan_id, chat):
        recorded["chat"] = chat
        return {}

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    monkeypatch.setattr("app.refine.run_agent", fake_run_agent)
    monkeypatch.setattr(main_module.repo, "set_chat", fake_set_chat)

    res = client().post(
        "/api/v1/plans/p1/refine",
        json={"message": "plan day 2 and 3 in Digha, help me choose a hotel"},
        headers=auth(),
    )
    assert res.status_code == 200, res.text
    text = recorded["chat"][1]["text"]
    assert "New plan" in text
    assert "Digha" in text
    assert "Le Roi Digha" in text
    assert "Hotels section" in text
