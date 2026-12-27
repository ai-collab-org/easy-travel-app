from datetime import date, timedelta
import json

import pytest

from app import agent
from app.models import CreatePlanRequest


def _req() -> CreatePlanRequest:
    start = (date.today() + timedelta(days=30)).isoformat()
    end = (date.today() + timedelta(days=30)).isoformat()
    return CreatePlanRequest.model_validate(
        {
            "place": {
                "placeId": "",
                "name": "Vancouver",
                "address": "Vancouver, British Columbia, Canada",
                "country": "Canada",
                "lat": 49.2827,
                "lon": -123.1207,
                "timezone": "America/Vancouver",
            },
            "start": start,
            "end": end,
            "startLocation": {
                "name": "Vancouver",
                "address": "Vancouver, British Columbia, Canada",
                "lat": 49.2827,
                "lon": -123.1207,
            },
            "commuteMode": "car",
            "adults": 2,
            "childrenAges": [],
            "rooms": 1,
            "purpose": "leisure",
            "interests": [],
            "pace": "balanced",
            "nationality": "IN",
            "currency": "CAD",
            "budgetMin": None,
            "budgetMax": None,
        }
    )


def _plan_json(start: str) -> str:
    return json.dumps(
        {
            "summary": "A day in Vancouver.",
            "days": [
                {
                    "date": start,
                    "weather": None,
                    "meals": ["Coffee", "Lunch"],
                    "travelTime": "15 min",
                    "cost": 50,
                    "sightseeing": "Walk the seawall.",
                    "stops": [],
                }
            ],
        }
    )


async def _run(monkeypatch, tool_names: list[str]):
    req = _req()
    calls: list[list[dict]] = []
    queried: list[str] = []
    searched: list[str] = []

    async def fake_model(messages, tools):
        calls.append(messages)
        if len(calls) == 1:
            return {
                "content": "",
                "tool_calls": [
                    {
                        "id": f"call-{index}",
                        "type": "function",
                        "function": {
                            "name": name,
                            "arguments": json.dumps(
                                {"start": req.start, "end": req.end}
                                if name in ("search_hotels", "get_weather")
                                else {}
                            ),
                        },
                    }
                    for index, name in enumerate(tool_names)
                ],
            }
        return {"content": _plan_json(req.start)}

    async def fake_places(query):
        queried.append(query)
        if "British Columbia" in query:
            return []
        return [{"placeId": "ChIJ_vancouver", "name": "Vancouver", "address": "BC, Canada"}]

    async def fake_offers(place_id, *args):
        searched.append(place_id)
        return []

    async def fake_insert(doc):
        return {"id": "plan-1", "created_at": "2026-12-27T00:00:00Z", **doc}

    monkeypatch.setattr(agent, "_model_request", fake_model)
    monkeypatch.setattr(agent, "search_hotel_places", fake_places)
    monkeypatch.setattr(agent, "search_offers", fake_offers)
    monkeypatch.setattr(agent.repo, "insert_plan", fake_insert)

    row = await agent.run_agent(req)
    return row, queried, searched


@pytest.mark.asyncio
async def test_search_hotels_resolves_place_id_when_resolve_place_skipped(monkeypatch):
    row, queried, searched = await _run(monkeypatch, ["search_hotels"])

    assert queried[0] == "Vancouver"
    assert searched == ["ChIJ_vancouver"]
    assert row["place_id"] == "ChIJ_vancouver"
    assert row["agent_trace"][0]["status"] == "ok"


@pytest.mark.asyncio
async def test_search_hotels_uses_place_id_resolved_by_resolve_place(monkeypatch):
    row, queried, searched = await _run(monkeypatch, ["resolve_place", "search_hotels"])

    assert queried == ["Vancouver"]
    assert searched == ["ChIJ_vancouver"]
    assert row["place_id"] == "ChIJ_vancouver"
    assert [entry["status"] for entry in row["agent_trace"]] == ["ok", "ok"]
