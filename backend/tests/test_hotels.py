from fastapi import HTTPException

from app.hotels import day_hotel_id, hotel_ids, selected_hotels, validate_hotel_assignment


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


def test_hotel_ids_collects_offer_ids():
    hotels = [{"offerId": "o1", "hotelId": "h1"}, {"hotelId": "h2"}]
    ids = hotel_ids(hotels)
    assert ids == {"o1", "h2"}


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
