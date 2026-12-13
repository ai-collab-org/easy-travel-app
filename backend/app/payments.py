from __future__ import annotations

import asyncio
from decimal import Decimal, ROUND_HALF_UP
from typing import Any
from urllib.parse import urlsplit

from fastapi import HTTPException

from .config import settings

try:  # pragma: no cover - import guard for a clear boot error
    import stripe
except ModuleNotFoundError:  # pragma: no cover
    stripe = None


def is_configured() -> bool:
    return stripe is not None and bool(settings.stripe_secret_key)


def _client() -> None:
    if not is_configured():
        raise HTTPException(500, "Stripe is not configured.")
    stripe.api_key = settings.stripe_secret_key
    stripe.max_network_retries = 2


def minor_units(amount: float) -> int:
    value = Decimal(str(amount)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    if value <= 0:
        raise HTTPException(409, "Verify a hotel price before paying.")
    return int(value * 100)


def _field(obj: Any, name: str, default: Any = None) -> Any:
    if obj is None:
        return default
    if isinstance(obj, dict):
        return obj.get(name, default)
    return getattr(obj, name, default)


def public_base_url(request) -> str:
    """The URL Stripe returns to. Configured value wins; otherwise use the
    browser's origin, restricted to localhost and *.vercel.app."""
    configured = settings.app_base_url.strip().rstrip("/")
    is_local = configured.startswith(("http://localhost", "http://127.0.0.1"))
    if configured and not is_local:
        return configured
    origin = (
        request.headers.get("x-app-origin")
        or request.headers.get("origin")
        or ""
    )
    if not origin:
        referer = request.headers.get("referer") or ""
        parts = urlsplit(referer)
        if parts.scheme and parts.netloc:
            origin = f"{parts.scheme}://{parts.netloc}"
    parts = urlsplit(origin)
    host = (parts.hostname or "").lower()
    if parts.scheme in ("http", "https") and host:
        if host in ("localhost", "127.0.0.1") or host.endswith(".vercel.app"):
            return f"{parts.scheme}://{parts.netloc}"
    if configured:
        return configured
    raise HTTPException(400, "The app URL is not configured.")


def _checkout_urls(plan_id: str, base: str) -> tuple[str, str]:
    base = base.rstrip("/")
    success = (
        f"{base}/?plan={plan_id}&checkout=return"
        "&session_id={CHECKOUT_SESSION_ID}#hotels"
    )
    cancel = f"{base}/?plan={plan_id}&checkout=cancel#hotels"
    return success, cancel


async def create_checkout(
    plan_id: str,
    prebook_id: str,
    hotel_name: str,
    amount: float,
    currency: str,
    base_url: str,
) -> dict:
    _client()
    unit_amount = minor_units(amount)
    success_url, cancel_url = _checkout_urls(plan_id, base_url)
    name = (hotel_name or "Hotel booking").strip()[:120]

    def run():
        return stripe.checkout.Session.create(
            mode="payment",
            allowed_payment_method_types=["card"],
            locale="en",
            line_items=[
                {
                    "quantity": 1,
                    "price_data": {
                        "currency": currency.lower(),
                        "unit_amount": unit_amount,
                        "product_data": {"name": name},
                    },
                }
            ],
            payment_intent_data={
                "capture_method": "manual",
                "description": f"Travio hotel booking · {prebook_id}",
                "metadata": {"plan_id": plan_id, "prebook_id": prebook_id},
            },
            metadata={
                "plan_id": plan_id,
                "prebook_id": prebook_id,
                "amount": f"{amount:.2f}",
                "currency": currency.upper(),
            },
            success_url=success_url,
            cancel_url=cancel_url,
            customer_creation="if_required",
        )

    try:
        session = await asyncio.to_thread(run)
    except stripe.error.StripeError as exc:  # pragma: no cover - network/upstream
        message = getattr(exc, "user_message", None) or "Stripe rejected the payment request."
        raise HTTPException(502, f"The payment service refused the request: {message}")
    except Exception:  # pragma: no cover
        raise HTTPException(502, "The payment service did not respond.")
    if not session.url:
        raise HTTPException(502, "The payment service did not return a payment page.")
    return {"url": session.url, "sessionId": session.id}


async def authorized_payment(
    session_id: str,
    plan_id: str,
    prebook_id: str,
    amount: float,
    currency: str,
) -> dict:
    """Confirm server-side that the session holds an uncaptured authorization
    for exactly this plan, prebook, amount and currency."""
    _client()

    def run():
        return stripe.checkout.Session.retrieve(
            session_id,
            expand=["payment_intent"],
        )

    try:
        session = await asyncio.to_thread(run)
    except stripe.error.InvalidRequestError:
        raise HTTPException(404, "That payment session does not exist.")
    except stripe.error.StripeError:  # pragma: no cover
        raise HTTPException(502, "The payment service did not answer.")
    except Exception:  # pragma: no cover
        raise HTTPException(502, "The payment service did not respond.")

    meta = _field(session, "metadata", {})
    if _field(meta, "plan_id") != plan_id:
        raise HTTPException(409, "That payment belongs to another plan.")
    if _field(meta, "prebook_id") != prebook_id:
        raise HTTPException(409, "That payment belongs to another hotel offer.")

    intent = _field(session, "payment_intent")
    intent_id = _field(intent, "id")
    status = _field(intent, "status")
    if not intent_id:
        raise HTTPException(409, "No payment was made for that session.")
    if status == "succeeded":
        raise HTTPException(409, "That payment was completed already.")
    if status != "requires_capture":
        raise HTTPException(409, "The payment was not authorized. Nothing was charged.")

    expected = minor_units(amount)
    if _field(intent, "amount") != expected:
        raise HTTPException(409, "The authorized amount does not match the hotel price.")
    if str(_field(intent, "currency", "")).upper() != currency.upper():
        raise HTTPException(409, "The authorized currency does not match the hotel price.")
    if _field(intent, "capture_method") != "manual":
        raise HTTPException(409, "The payment is not set up for two-step capture.")

    return {"paymentIntentId": intent_id, "status": status}


async def capture(payment_intent_id: str) -> None:
    _client()

    def run():
        return stripe.PaymentIntent.capture(
            payment_intent_id,
            idempotency_key=f"capture-{payment_intent_id}",
        )

    try:
        await asyncio.to_thread(run)
    except stripe.error.InvalidRequestError as exc:
        raise HTTPException(502, "The authorized payment could not be captured.")
    except Exception:  # pragma: no cover
        raise HTTPException(502, "The payment service did not respond.")


async def cancel(payment_intent_id: str) -> None:
    _client()

    def run():
        return stripe.PaymentIntent.cancel(
            payment_intent_id,
            idempotency_key=f"cancel-{payment_intent_id}",
        )

    try:
        await asyncio.to_thread(run)
    except Exception:
        # Releasing the authorization is best effort; it expires on its own.
        return None
