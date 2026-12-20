from pydantic import ValidationError

import pytest

from app.models import CreatePlanRequest, PlaceRequest, RefineRequest, RefineOverrides, RouteLocation
from app.refine import build_refinement_context, row_to_create_request


def base_row():
    return {
        "place": "Paris",
        "country": "France",
        "place_id": "p1",
        "lat": 48.85,
        "lon": 2.35,
        "timezone": "Europe/Paris",
        "start_date": "2026-01-01",
        "end_date": "2026-01-03",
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
    }


def base_request_kwargs():
    return {
        "place": PlaceRequest(name="Paris"),
        "start": "2026-01-01",
        "end": "2026-01-02",
        "start_location": RouteLocation(name="CDG", lat=49.0, lon=2.55),
        "adults": 1,
        "rooms": 1,
        "purpose": "leisure",
        "nationality": "US",
    }


def test_refine_request_message_bounds():
    assert RefineRequest(plan_id="p1", message="relax day 2").plan_id == "p1"
    with pytest.raises(ValidationError):
        RefineRequest(plan_id="p1", message="")
    with pytest.raises(ValidationError):
        RefineRequest(plan_id="p1", message="x" * 501)


def test_create_request_refinement_validation():
    kwargs = base_request_kwargs()
    assert CreatePlanRequest(**kwargs, refinement="make day 2 relaxed").refinement == "make day 2 relaxed"
    with pytest.raises(ValidationError):
        CreatePlanRequest(**kwargs, refinement="   ")
    with pytest.raises(ValidationError):
        CreatePlanRequest(**kwargs, refinement="x" * 501)


def test_row_to_create_request_applies_overrides():
    request = row_to_create_request(
        base_row(),
        RefineOverrides(start="2026-02-01", pace="relaxed", interests=["food", "museums"], currency="EUR"),
    )
    assert request.start == "2026-02-01"
    assert request.pace == "relaxed"
    assert request.interests == ["food", "museums"]
    assert request.currency == "EUR"
    assert request.end == "2026-01-03"
    assert request.place.name == "Paris"


def test_row_to_create_request_keeps_row_values_without_overrides():
    request = row_to_create_request(base_row())
    assert request.start == "2026-01-01"
    assert request.end == "2026-01-03"
    assert request.pace == "balanced"
    assert request.interests == ["food"]
    assert request.currency == "USD"


def test_build_refinement_context_lists_days():
    row = {
        "plan": {
            "days": [
                {
                    "date": "2026-01-01",
                    "meals": ["Coffee"],
                    "stops": [{"name": "Café A"}],
                    "sightseeing": "Nice start",
                }
            ]
        }
    }
    text = build_refinement_context(row)
    assert "2026-01-01" in text
    assert "Café A" in text
    assert "Nice start" in text


def test_build_refinement_context_includes_hotels_offers_and_day_assignments():
    row = {
        "place": "Siliguri",
        "currency": "INR",
        "hotel": {"offerId": "o1", "hotelId": "h1", "name": "Siliguri Stay"},
        "hotels": [{"offerId": "o1", "hotelId": "h1", "name": "Siliguri Stay"}],
        "hotel_offers": [
            {
                "offerId": "o2",
                "hotelId": "h2",
                "name": "Digha Beach Hotel",
                "place": "Digha",
                "total": 5000,
                "currency": "INR",
            }
        ],
        "plan": {
            "days": [
                {
                    "date": "2026-01-01",
                    "hotelId": "h1",
                    "meals": ["Coffee"],
                    "sightseeing": "Start",
                }
            ]
        },
    }
    text = build_refinement_context(row)
    assert "hotelId=h1" in text
    assert "Siliguri Stay" in text
    assert "Digha Beach Hotel" in text
    assert "place=Digha" in text


def test_build_refinement_context_empty_plan():
    assert build_refinement_context({"plan": {"days": []}}) == "No days in the stored plan."
