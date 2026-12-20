from datetime import date, timedelta
import base64
import re
import zlib
from fastapi import HTTPException
import pytest
from app.plan_service import add_month, split_occupancies, validate_range, strip_prices
from app.nuitee import normalise_offers, allowed_photo
from app.exports import build_pdf, build_xlsx


def test_split_and_guards():
    occ, summary = split_occupancies(3, [8, 9], 2)
    assert occ[0]["adults"] == 2 and occ[0]["children"] == [8]
    assert occ[1]["adults"] == 1 and occ[1]["children"] == [9]
    with pytest.raises(HTTPException):
        split_occupancies(1, [4], 2)
    with pytest.raises(HTTPException):
        split_occupancies(2, [], 6)


def test_date_bounds():
    today = date.today()
    start = today + timedelta(days=30)
    end = start + timedelta(days=2)
    validate_range(start.isoformat(), end.isoformat())
    with pytest.raises(HTTPException):
        validate_range((today - timedelta(days=1)).isoformat(), end.isoformat())
    with pytest.raises(HTTPException):
        validate_range(start.isoformat(), (add_month(start) + timedelta(days=1)).isoformat())


def test_offer_normalisation_merges_content():
    payload = {
        "data": [
            {
                "hotelId": "h1",
                "roomTypes": [
                    {
                        "offerId": "offer-1",
                        "offerRetailRate": {"amount": 200, "currency": "INR"},
                        "rates": [{"name": "Double", "mappedRoomId": "r1", "retailRate": {}}],
                    }
                ],
            }
        ]
    }
    content = [{
        "id": "h1",
        "name": "Hotel One",
        "latitude": 48.8566,
        "longitude": 2.3522,
        "main_photo": "https://q-xx.bstatic.com/a.jpg",
    }]
    offers = normalise_offers(payload, content, 2, "2026-12-03T00:00:00Z", "INR")
    assert len(offers) == 1
    assert offers[0].total == 200 and offers[0].per_night == 100
    assert offers[0].currency == "INR" and offers[0].room_id == "r1"
    assert offers[0].lat == 48.8566 and offers[0].lon == 2.3522


def test_photo_policy_and_price_stripping():
    assert allowed_photo("https://q-xx.bstatic.com/a.jpg")
    assert not allowed_photo("http://q-xx.bstatic.com/a.jpg")
    assert not allowed_photo("https://localhost/a.jpg")
    assert "price" not in strip_prices("Great walk. It costs $20.").lower()


def _row():
    return {
        "id": "p1",
        "created_at": "2026-12-03T00:00:00Z",
        "place": "Paris",
        "country": "France",
        "start_date": "2027-01-10",
        "end_date": "2027-01-11",
        "currency": "INR",
        "adults": 2,
        "children_ages": [],
        "rooms": 1,
        "preference": "Leisure trip",
        "plan": {
            "summary": "Two days.",
            "days": [
                {"date": "2027-01-10", "weather": None, "meals": ["a", "b"], "travelTime": "10 min", "cost": 1000, "sightseeing": "Walk."},
                {"date": "2027-01-11", "weather": None, "meals": ["c"], "travelTime": "15 min", "cost": 1200, "sightseeing": "Museum."},
            ],
        },
        "hotel": None,
        "budget_min": 1000,
        "budget_max": 3000,
    }


def test_exports_are_real_files():
    xlsx = build_xlsx(_row())
    pdf = build_pdf(_row())
    assert xlsx[:2] == b"PK"
    assert pdf[:5] == b"%PDF-"


def _pdf_text(pdf: bytes) -> str:
    chunks = []
    for match in re.finditer(rb"stream\r?\n(.*?)endstream", pdf, re.S):
        data = match.group(1).strip()
        try:
            chunks.append(
                zlib.decompress(base64.a85decode(data, adobe=True)).decode("latin1")
            )
        except Exception:
            continue
    return "\n".join(chunks)


def test_exports_include_all_selected_hotels():
    row = _row()
    hotel1 = {
        "offerId": "o1",
        "hotelId": "h1",
        "name": "Hotel One",
        "address": "Addr One",
        "total": 1000,
        "perNight": 500,
        "roomName": "Deluxe",
        "verifiedAt": "2027-01-01",
        "stars": 4,
        "rating": 8.5,
    }
    hotel2 = {
        "offerId": "o2",
        "hotelId": "h2",
        "name": "Hotel Two",
        "address": "Addr Two",
        "total": 2000,
        "perNight": 1000,
        "roomName": "Suite",
        "verifiedAt": "2027-01-01",
        "stars": 5,
        "rating": 9.1,
    }
    row["hotel"] = hotel1
    row["hotels"] = [hotel1, hotel2]
    row["plan"]["days"][0]["hotelId"] = "h1"
    row["plan"]["days"][1]["hotelId"] = "h2"

    pdf_text = _pdf_text(build_pdf(row))
    assert "Your hotels" in pdf_text
    assert "Hotel One" in pdf_text and "Room: Deluxe" in pdf_text
    assert "Hotel Two" in pdf_text and "Room: Suite" in pdf_text
    assert "Stay on: Day 1" in pdf_text and "Stay on: Day 2" in pdf_text
    assert "Stay: Hotel Two" in pdf_text

    from openpyxl import load_workbook
    from io import BytesIO

    ws = load_workbook(BytesIO(build_xlsx(row)))["Itinerary"]
    values = [ws.cell(row=r, column=1).value for r in range(1, ws.max_row + 1)]
    assert any("Hotel One" in str(v) for v in values)
    assert any("Hotel Two" in str(v) for v in values)
