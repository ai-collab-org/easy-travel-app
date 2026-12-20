import asyncio

from fastapi import HTTPException

from app import hotels as hotels_module
from app.hotels import (
    apply_refinement_preservation,
    day_hotel_id,
    ensure_offer_places,
    hotel_ids,
    merge_offers,
    resolve_hotel_reference,
    selected_hotels,
    validate_hotel_assignment,
)


def row_with(hotels, days):
    return {
        "hotel": hotels[0] if hotels else None,
        "hotels": hotels,
        "plan": {"days": days},
    }


def day(date, hotel_id=None):
    item = {"date": date, "meals": ["Lunch"], "travelTime": "1h", "cost": 10, "sightseeing": "s"}
    if hotel_id:
        item["hotelId"] = hotel_id
    return item


def test_selected_hotels_prefers_list_and_falls_back_to_legacy():
    hotel = {"offerId": "o1", "name": "H1"}
    row = {"hotel": hotel, "hotels": [hotel]}
    assert selected_hotels(row) == [hotel]
    row = {"hotel": hotel}
    assert selected_hotels(row) == [hotel]
    assert selected_hotels({}) == []


def test_hotel_ids_collects_both_aliases():
    hotels = [{"offerId": "o1", "hotelId": "h1"}, {"hotelId": "h2"}]
    ids = hotel_ids(hotels)
    assert ids == {"o1", "h1", "h2"}


def test_day_hotel_id_reads_camel_and_snake():
    assert day_hotel_id({"hotelId": "o1"}) == "o1"
    assert day_hotel_id({"hotel_id": "o1"}) == "o1"
    assert day_hotel_id({"date": "2026-01-01"}) is None


def test_validate_accepts_consecutive_day_assignment():
    hotels = [{"offerId": "o1"}, {"offerId": "o2"}]
    days = [
        day("2026-01-01", "o1"),
        day("2026-01-02"),
        day("2026-01-03", "o2"),
        day("2026-01-04", "o2"),
    ]
    validate_hotel_assignment(row_with(hotels, days))


def test_validate_rejects_unknown_hotel_id():
    hotels = [{"offerId": "o1"}]
    days = [day("2026-01-01", "o9")]
    try:
        validate_hotel_assignment(row_with(hotels, days))
    except HTTPException as exc:
        assert exc.status_code == 400
    else:
        raise AssertionError("expected HTTPException")


def test_validate_accepts_day_referencing_search_result_offer():
    hotels = []
    offers = [{"offerId": "o1", "hotelId": "h1", "name": "Hotel One"}]
    days = [day("2026-01-01", "o1"), day("2026-01-02", "h1")]
    validate_hotel_assignment(row_with(hotels, days) | {"hotel_offers": offers})


def test_validate_allows_non_consecutive_assignment():
    hotels = [{"offerId": "o1"}]
    days = [day("2026-01-01", "o1"), day("2026-01-02"), day("2026-01-03", "o1")]
    validate_hotel_assignment(row_with(hotels, days))


def test_validate_accepts_selected_hotel_referenced_by_hotel_id():
    hotels = [{"offerId": "offer-long", "hotelId": "lp123"}]
    days = [day("2026-01-01", "lp123")]
    validate_hotel_assignment(row_with(hotels, days))


def test_resolve_hotel_reference_matches_both_ids():
    row = {
        "hotels": [{"offerId": "o1", "hotelId": "h1", "name": "One"}],
        "hotel_offers": [{"offerId": "o2", "hotelId": "h2", "name": "Two"}],
    }
    assert resolve_hotel_reference(row, "o1")["name"] == "One"
    assert resolve_hotel_reference(row, "h1")["name"] == "One"
    assert resolve_hotel_reference(row, "o2")["name"] == "Two"
    assert resolve_hotel_reference(row, "h2")["name"] == "Two"
    assert resolve_hotel_reference(row, "missing") is None
    assert resolve_hotel_reference(row, None) is None


def test_merge_offers_deduplicates_and_keeps_place():
    base = [
        {"offerId": "o1", "hotelId": "h1", "name": "One", "place": "Siliguri"},
        {"offerId": "o2", "hotelId": "h2", "name": "Two", "place": "Digha"},
    ]
    extra = [
        {"offerId": "o2", "hotelId": "h2", "name": "Two", "place": "Digha", "total": 99},
        {"offerId": "o3", "hotelId": "h3", "name": "Three", "place": "Digha"},
    ]
    merged = merge_offers(base, extra)
    assert [item["offerId"] for item in merged] == ["o1", "o2", "o3"]
    assert merged[1]["total"] == 99
    assert merged[0]["place"] == "Siliguri"


def test_merge_offers_replaces_legacy_untagged_duplicate_by_hotel_and_room():
    legacy = [
        {
            "offerId": "old-offer",
            "hotelId": "lp-darj",
            "name": "Sterling Darjeeling",
            "roomName": "Deluxe",
            "place": None,
        }
    ]
    fresh = [
        {
            "offerId": "new-offer",
            "hotelId": "lp-darj",
            "name": "Sterling Darjeeling",
            "roomName": "Deluxe",
            "place": "Darjeeling",
        }
    ]
    merged = merge_offers(legacy, fresh)
    assert len(merged) == 1
    assert merged[0]["offerId"] == "new-offer"
    assert merged[0]["place"] == "Darjeeling"


def test_apply_refinement_preservation_carries_hotels_offers_and_day_assignments():
    selected = {"offerId": "o1", "hotelId": "h1", "name": "One"}
    offers = [{"offerId": "o1", "hotelId": "h1", "name": "One", "place": "Siliguri"}]
    target = {
        "hotel": selected,
        "hotels": [selected],
        "hotel_offers": offers,
        "plan": {"days": [{"date": "2026-01-01", "hotelId": "h1"}]},
    }
    row = {
        "hotel": None,
        "hotels": [],
        "hotel_offers": [
            {"offerId": "o2", "hotelId": "h2", "name": "Two", "place": "Digha"}
        ],
        "plan": {"days": [{"date": "2026-01-01"}, {"date": "2026-01-02", "hotelId": "h2"}]},
    }
    apply_refinement_preservation(target, row)
    assert row["hotel"]["offerId"] == "o1"
    assert [h["offerId"] for h in row["hotels"]] == ["o1"]
    assert [o["offerId"] for o in row["hotel_offers"]] == ["o1", "o2"]
    assert row["plan"]["days"][0]["hotelId"] == "h1"
    assert row["plan"]["days"][1]["hotelId"] == "h2"


def place_row(offers, selected=None):
    return {
        "place": "Siliguri",
        "lat": 26.7271,
        "lon": 88.3953,
        "hotel_offers": offers,
        "hotels": selected or [],
    }


def test_ensure_offer_places_tags_nearby_offers_with_destination():
    row = place_row(
        [
            {"offerId": "o1", "hotelId": "h1", "name": "One", "lat": 26.72, "lon": 88.42},
            {"offerId": "o2", "hotelId": "h2", "name": "Two", "lat": 26.69, "lon": 88.35, "place": "Siliguri"},
        ]
    )
    assert asyncio.run(ensure_offer_places(row)) is True
    assert row["hotel_offers"][0]["place"] == "Siliguri"
    assert row["hotel_offers"][1]["place"] == "Siliguri"


def test_ensure_offer_places_separates_far_search_into_its_own_place(monkeypatch):
    calls: list[tuple[float, float]] = []

    async def fake_reverse(lat: float, lon: float) -> str:
        calls.append((lat, lon))
        return "Gangtok"

    monkeypatch.setattr(hotels_module, "reverse_place_name", fake_reverse)
    row = place_row(
        [
            {"offerId": "o1", "hotelId": "h1", "name": "Siliguri One", "lat": 26.72, "lon": 88.42},
            {"offerId": "o2", "hotelId": "h2", "name": "Siliguri Two", "lat": 26.71, "lon": 88.40},
            {"offerId": "o3", "hotelId": "h3", "name": "Gangtok One", "lat": 27.331, "lon": 88.613},
            {"offerId": "o4", "hotelId": "h4", "name": "Gangtok Two", "lat": 27.325, "lon": 88.612},
        ],
        selected=[{"offerId": "o3", "hotelId": "h3", "name": "Gangtok One", "lat": 27.331, "lon": 88.613}],
    )
    assert asyncio.run(ensure_offer_places(row)) is True
    places = {o["offerId"]: o["place"] for o in row["hotel_offers"]}
    assert places == {
        "o1": "Siliguri",
        "o2": "Siliguri",
        "o3": "Gangtok",
        "o4": "Gangtok",
    }
    assert row["hotels"][0]["place"] == "Gangtok"
    assert len(calls) == 1


def test_ensure_offer_places_reuses_nearby_tagged_place_without_reverse(monkeypatch):
    async def fail_reverse(lat: float, lon: float) -> str:
        raise AssertionError("reverse geocode should not be called")

    monkeypatch.setattr(hotels_module, "reverse_place_name", fail_reverse)
    row = {
        "place": "Siliguri",
        "lat": 26.7271,
        "lon": 88.3953,
        "hotel_offers": [
            {"offerId": "o1", "hotelId": "h1", "name": "Tagged", "lat": 27.041, "lon": 88.263, "place": "Darjeeling"},
            {"offerId": "o2", "hotelId": "h2", "name": "Untagged", "lat": 27.045, "lon": 88.266},
        ],
    }
    assert asyncio.run(ensure_offer_places(row)) is True
    assert row["hotel_offers"][0]["place"] == "Darjeeling"
    assert row["hotel_offers"][1]["place"] == "Darjeeling"


def test_ensure_offer_places_is_noop_when_every_offer_is_tagged(monkeypatch):
    async def fail_reverse(lat: float, lon: float) -> str:
        raise AssertionError("reverse geocode should not be called")

    monkeypatch.setattr(hotels_module, "reverse_place_name", fail_reverse)
    row = place_row(
        [
            {"offerId": "o1", "hotelId": "h1", "name": "One", "lat": 26.72, "lon": 88.42, "place": "Siliguri"},
            {"offerId": "o2", "hotelId": "h2", "name": "Two", "lat": 27.33, "lon": 88.61, "place": "Gangtok"},
        ]
    )
    assert asyncio.run(ensure_offer_places(row)) is False
    assert row["hotel_offers"][0]["place"] == "Siliguri"
    assert row["hotel_offers"][1]["place"] == "Gangtok"
