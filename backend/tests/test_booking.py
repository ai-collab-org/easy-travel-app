import asyncio
import json

import httpx
import pytest
import respx
from pydantic import ValidationError

from app.config import settings
from app.models import CreateBookingRequest, EmailExportRequest
from app.nuitee import book


def valid_booking() -> dict:
    return {
        "holder": {
            "firstName": "Ame",
            "lastName": "Rao",
            "email": "ame@example.com",
            "phone": "9876543210",
        },
        "guests": [
            {
                "occupancyNumber": 1,
                "firstName": "Ame",
                "lastName": "Rao",
                "email": "ame@example.com",
            }
        ],
        "card": {
            "number": "4242 4242 4242 4242",
            "cvc": "123",
            "expiryMonth": "12",
            "expiryYear": "2030",
        },
    }


def test_booking_request_normalises_card_number():
    req = CreateBookingRequest.model_validate(valid_booking())
    assert req.card.number == "4242424242424242"
    payload = req.holder.model_dump(by_alias=True)
    assert payload["firstName"] == "Ame"


def test_booking_request_rejects_bad_email():
    body = valid_booking()
    body["holder"]["email"] = "not-an-email"
    with pytest.raises(ValidationError):
        CreateBookingRequest.model_validate(body)


def test_booking_request_rejects_bad_card():
    body = valid_booking()
    body["card"]["cvc"] = "1"
    with pytest.raises(ValidationError):
        CreateBookingRequest.model_validate(body)
    body = valid_booking()
    body["card"]["number"] = "4242"
    with pytest.raises(ValidationError):
        CreateBookingRequest.model_validate(body)


def test_booking_request_requires_guests():
    body = valid_booking()
    body["guests"] = []
    with pytest.raises(ValidationError):
        CreateBookingRequest.model_validate(body)


def test_email_request_validates_email_and_format():
    assert EmailExportRequest.model_validate({"email": "ame@example.com", "format": "pdf"})
    with pytest.raises(ValidationError):
        EmailExportRequest.model_validate({"email": "nope", "format": "pdf"})
    with pytest.raises(ValidationError):
        EmailExportRequest.model_validate({"email": "ame@example.com", "format": "docx"})


def test_book_sandbox_uses_acc_credit_card():
    body = valid_booking()
    holder = body["holder"]
    guests = body["guests"]
    card = body["card"]

    async def run():
        with respx.mock:
            route = respx.post(f"{settings.book_base_url}/rates/book").mock(
                return_value=httpx.Response(
                    200,
                    json={
                        "data": {
                            "bookingId": "B123",
                            "status": "CONFIRMED",
                            "checkin": "2027-02-10",
                            "checkout": "2027-02-12",
                            "currency": "USD",
                            "price": 431.16,
                            "hotel": {"hotelId": "lp1", "name": "Test Hotel"},
                        }
                    },
                )
            )
            result = await book("PB123", holder, guests, card)
            sent = json.loads(route.calls[0].request.content)
            assert route.called
            assert sent["prebookId"] == "PB123"
            assert settings.sandbox is True
            assert sent["payment"] == {"method": "ACC_CREDIT_CARD"}
            assert result["bookingId"] == "B123"
            assert result["method"] == "ACC_CREDIT_CARD"

    asyncio.run(run())


def test_book_rejects_missing_booking_id():
    async def run():
        with respx.mock:
            respx.post(f"{settings.book_base_url}/rates/book").mock(
                return_value=httpx.Response(200, json={"data": {}})
            )
            with pytest.raises(Exception):
                await book("PB123", valid_booking()["holder"], valid_booking()["guests"], valid_booking()["card"])

    asyncio.run(run())
