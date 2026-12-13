import asyncio
import json

import httpx
import pytest
import respx
from pydantic import ValidationError

from app.config import settings
from app.models import CheckoutCompleteRequest, CheckoutRequest, EmailExportRequest
from app.nuitee import book
from app import payments
from fastapi import HTTPException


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
    }


def test_checkout_request_accepts_a_valid_holder():
    req = CheckoutRequest.model_validate(valid_booking())
    import json as _json

    payload = _json.loads(req.model_dump_json(by_alias=True))
    assert payload["holder"]["firstName"] == "Ame"
    assert payload["guests"][0]["occupancyNumber"] == 1


def test_checkout_request_rejects_bad_email():
    body = valid_booking()
    body["holder"]["email"] = "not-an-email"
    with pytest.raises(ValidationError):
        CheckoutRequest.model_validate(body)


def test_checkout_request_requires_guests():
    body = valid_booking()
    body["guests"] = []
    with pytest.raises(ValidationError):
        CheckoutRequest.model_validate(body)


def test_checkout_complete_requires_a_session_id():
    body = valid_booking()
    with pytest.raises(ValidationError):
        CheckoutCompleteRequest.model_validate(body)
    body["sessionId"] = "cs_test_1234567890"
    req = CheckoutCompleteRequest.model_validate(body)
    assert req.session_id == "cs_test_1234567890"


def test_email_request_validates_email_and_format():
    assert EmailExportRequest.model_validate({"email": "ame@example.com", "format": "pdf"})
    with pytest.raises(ValidationError):
        EmailExportRequest.model_validate({"email": "nope", "format": "pdf"})
    with pytest.raises(ValidationError):
        EmailExportRequest.model_validate({"email": "ame@example.com", "format": "docx"})


def test_book_sandbox_uses_acc_credit_card(monkeypatch):
    monkeypatch.setattr(settings, "hotel_api_key", "sand_test")
    monkeypatch.setattr(settings, "sandbox", True)
    body = valid_booking()
    holder = body["holder"]
    guests = body["guests"]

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
            result = await book("PB123", holder, guests)
            sent = json.loads(route.calls[0].request.content)
            assert route.called
            assert sent["prebookId"] == "PB123"
            assert settings.sandbox is True
            assert sent["payment"] == {"method": "ACC_CREDIT_CARD"}
            assert result["bookingId"] == "B123"
            assert result["method"] == "ACC_CREDIT_CARD"

    asyncio.run(run())


def test_book_rejects_missing_booking_id(monkeypatch):
    monkeypatch.setattr(settings, "hotel_api_key", "sand_test")
    monkeypatch.setattr(settings, "sandbox", True)
    async def run():
        with respx.mock:
            respx.post(f"{settings.book_base_url}/rates/book").mock(
                return_value=httpx.Response(200, json={"data": {}})
            )
            with pytest.raises(Exception):
                await book("PB123", valid_booking()["holder"], valid_booking()["guests"])

    asyncio.run(run())


def test_payment_amounts_are_converted_to_minor_units():
    assert payments.minor_units(431.16) == 43116
    assert payments.minor_units(0.1 + 0.2) == 30
    assert payments.minor_units(104392.89) == 10439289
    with pytest.raises(HTTPException):
        payments.minor_units(0)
    with pytest.raises(HTTPException):
        payments.minor_units(-5)


def test_payments_refuse_to_start_without_a_key(monkeypatch):
    monkeypatch.setattr(payments.settings, "stripe_secret_key", "")

    async def run():
        with pytest.raises(HTTPException) as err:
            await payments.create_checkout("plan", "prebook", "Hotel", 10.0, "USD", "")
        assert err.value.detail == "Stripe is not configured."
        with pytest.raises(HTTPException):
            await payments.authorized_payment("cs_test_x", "plan", "prebook", 10.0, "USD")

    asyncio.run(run())


def test_book_live_without_an_agency_card_is_refused(monkeypatch):
    monkeypatch.setattr(settings, "hotel_api_key", "live_test")
    monkeypatch.setattr(settings, "sandbox", False)

    async def run():
        with pytest.raises(HTTPException) as err:
            await book("PB123", valid_booking()["holder"], valid_booking()["guests"])
        assert "Nothing was charged" in err.value.detail

    asyncio.run(run())


class _Req:
    def __init__(self, headers):
        self.headers = headers


def test_public_base_url_comes_from_the_browser_origin(monkeypatch):
    monkeypatch.setattr(payments.settings, "app_base_url", "")
    req = _Req({"origin": "https://travio-app-steel.vercel.app"})
    assert payments.public_base_url(req) == "https://travio-app-steel.vercel.app"
    req = _Req({"origin": "http://localhost:3001"})
    assert payments.public_base_url(req) == "http://localhost:3001"
    req = _Req({"referer": "https://travio-app-steel.vercel.app/?plan=x"})
    assert payments.public_base_url(req) == "https://travio-app-steel.vercel.app"


def test_public_base_url_prefers_the_bff_origin_header(monkeypatch):
    monkeypatch.setattr(payments.settings, "app_base_url", "http://localhost:3001")
    req = _Req({
        "x-app-origin": "https://travio-app-steel.vercel.app",
        "origin": "https://evil.example",
    })
    assert payments.public_base_url(req) == "https://travio-app-steel.vercel.app"


def test_public_base_url_refuses_foreign_origins(monkeypatch):
    monkeypatch.setattr(payments.settings, "app_base_url", "")
    with pytest.raises(HTTPException):
        payments.public_base_url(_Req({"origin": "https://evil.example"}))
    with pytest.raises(HTTPException):
        payments.public_base_url(_Req({}))


def test_public_base_url_prefers_a_real_configured_value(monkeypatch):
    monkeypatch.setattr(payments.settings, "app_base_url", "https://travio.example")
    assert payments.public_base_url(_Req({"origin": "https://evil.example"})) == "https://travio.example"


def test_public_base_url_ignores_a_localhost_config_on_a_hosted_origin(monkeypatch):
    monkeypatch.setattr(payments.settings, "app_base_url", "http://localhost:3001")
    req = _Req({"origin": "https://travio-app-steel.vercel.app"})
    assert payments.public_base_url(req) == "https://travio-app-steel.vercel.app"
