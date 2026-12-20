from __future__ import annotations

import secrets
from datetime import datetime, timezone
from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse, Response, StreamingResponse
from .approval import decision_page, send_approval_email
from .preview import plan_preview_html
from .config import settings
from .models import CheckoutCompleteRequest, CheckoutRequest, CreatePlanRequest, DayHotelRequest, EmailExportRequest, HotelOffer, HotelSearchRequest, HotelSnapshot, Plan, RefineRequest
from .plan_service import suggest_places, split_occupancies
from .nuitee import book, hotel_coordinates, hotel_photos, prebook, search_offers
from .agent import run_agent, run_agent_stream
from .hotels import resolve_hotel_reference, selected_hotels, validate_hotel_assignment
from .refine import refine_plan
from .repo import repo
from .exports import build_pdf, build_xlsx, filename
from .emailer import send_email, send_export_email
from .payments import authorized_payment, cancel, capture, create_checkout, public_base_url
from .services.apply_routes import apply_hotel_routes
from .services.routing import route_location_suggestions

app = FastAPI(title="Travio API", version="1.0.0")

if settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
    )


@app.exception_handler(HTTPException)
async def http_error(_request: Request, exc: HTTPException):
    return JSONResponse(
        {"error": {"code": str(exc.status_code), "message": str(exc.detail)}},
        status_code=exc.status_code,
    )


@app.middleware("http")
async def service_token(request: Request, call_next):
    path = request.url.path
    if (
        path.startswith("/api/v1")
        and path not in ("/api/v1/health",)
        and not path.startswith("/api/v1/approval/")
        and not (
            path.startswith("/api/v1/plans/")
            and path.endswith("/preview")
            and len(path.strip("/").split("/")) == 5
        )
    ):
        if not settings.internal_token or request.headers.get("X-Internal-Token") != settings.internal_token:
            return JSONResponse(
                {"error": {"code": "401", "message": "Unauthorized."}}, status_code=401
            )
    return await call_next(request)


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/api/v1/health")
async def api_health():
    return {"status": "ok"}


@app.get("/api/v1/places")
async def places(q: str = ""):
    query = q.strip()
    if len(query) < 2:
        return {"results": []}
    return {"results": await suggest_places(query)}


@app.get("/api/v1/route-locations")
async def route_locations(
    q: str = "",
    airport_only: bool = Query(False, alias="airportOnly"),
    destination: str = "",
    near_lat: float | None = Query(None, ge=-90, le=90, alias="nearLat"),
    near_lon: float | None = Query(None, ge=-180, le=180, alias="nearLon"),
):
    if (near_lat is None) != (near_lon is None):
        raise HTTPException(400, "Provide both nearLat and nearLon.")
    near = (near_lat, near_lon) if near_lat is not None and near_lon is not None else None
    return {
        "results": await route_location_suggestions(
            q,
            airport_only=airport_only,
            near=near,
            destination=destination,
        )
    }


@app.get("/api/v1/plans")
async def plans(limit: int = 20):
    return await repo.list_plans(max(1, min(limit, 50)))


@app.get("/api/v1/plans/{plan_id}")
async def plan(plan_id: str):
    return await repo.get_plan(plan_id)


async def _approval_decision(token: str, decision: str) -> HTMLResponse:
    row = await repo.get_plan_by_token(token)
    if row is None or row.get("status") != "pending_approval":
        return decision_page(
            "This approval link is no longer valid. The plan is not waiting for approval."
        )
    try:
        await repo.decide_plan_approval(row["id"], decision)
    except HTTPException as exc:
        if exc.status_code == 409:
            return decision_page(
                "This approval link is no longer valid. The plan is not waiting for approval."
            )
        raise
    if decision == "approved":
        message = (
            "The plan is approved. Its status is now finalized; "
            "the PDF download is enabled."
        )
    else:
        message = (
            "The plan was rejected. The plan stays a draft; "
            "the PDF download stays disabled until a new approval is requested."
        )
    return decision_page(message)


@app.get("/api/v1/plans/{plan_id}/preview")
async def plan_preview(plan_id: str):
    row = await repo.get_plan(plan_id)
    return HTMLResponse(plan_preview_html(row))


@app.get("/api/v1/approval/approve/{token}")
async def approval_approve(token: str):
    return await _approval_decision(token, "approved")


@app.get("/api/v1/approval/reject/{token}")
async def approval_reject(token: str):
    return await _approval_decision(token, "rejected")


@app.post("/api/v1/plans/{plan_id}/approval-request")
async def request_approval(plan_id: str, request: Request):
    if not settings.approver_email:
        raise HTTPException(
            500,
            "APPROVER_EMAIL is not configured on the backend. Set it in backend/.env.",
        )
    row = await repo.get_plan(plan_id)
    if row is None:
        raise HTTPException(404, "Plan not found.")
    status = row.get("status")
    if status not in ("draft", "pending_approval"):
        raise HTTPException(
            409,
            f"This plan cannot request approval (status: {status}).",
        )
    token = secrets.token_urlsafe(32)
    base = public_base_url(request)
    approve_url = f"{base}/api/backend/approval/approve/{token}"
    reject_url = f"{base}/api/backend/approval/reject/{token}"
    view_url = f"{base}/api/backend/plans/{plan_id}/preview"
    await repo.set_plan_approval_request(plan_id, token)
    try:
        await send_approval_email(
            settings.approver_email,
            row.get("place") or "your trip",
            row.get("start_date") or "",
            row.get("end_date") or "",
            approve_url,
            reject_url,
            view_url,
        )
    except HTTPException:
        await repo.reset_plan_approval(plan_id)
        raise
    return {
        "ok": True,
        "status": "pending_approval",
        "approver": settings.approver_email,
        "plan": row.get("id"),
    }


@app.post("/api/v1/plans/stream")
async def create_stream(req: CreatePlanRequest):
    return StreamingResponse(
        run_agent_stream(req),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/v1/plans", status_code=201)
async def create(req: CreatePlanRequest):
    row = await run_agent(req)
    return {"id": row["id"], "plan": row}


@app.post("/api/v1/plans/{plan_id}/refine")
async def refine(plan_id: str, req: RefineRequest):
    return await refine_plan(plan_id, req)


@app.post("/api/v1/hotels/search")
async def hotels(req: HotelSearchRequest):
    occupancies, summary = split_occupancies(req.adults, req.children_ages, req.rooms)
    offers = await search_offers(
        req.place_id,
        req.start,
        req.end,
        occupancies,
        req.nationality,
        req.purpose,
        req.currency,
    )
    return {
        "offers": [offer.model_dump(by_alias=True) for offer in offers],
        "summary": summary,
        "cached": False,
    }


@app.get("/api/v1/hotels/{hotel_id}/photos")
async def photos(hotel_id: str):
    if not hotel_id or len(hotel_id) > 40:
        raise HTTPException(400, "Invalid hotel.")
    return (await hotel_photos(hotel_id)).model_dump(by_alias=True)


@app.post("/api/v1/plans/{plan_id}/hotel")
async def select_hotel(plan_id: str, offer: HotelOffer):
    row = await repo.get_plan(plan_id)
    if row is not None and row.get("status") == "finalized":
        row = await repo.reset_plan_approval(plan_id)
    validate_hotel_assignment(row)
    _, summary = split_occupancies(
        int(row.get("adults") or 0),
        list(row.get("children_ages") or []),
        int(row.get("rooms") or 1),
    )
    result = await prebook(offer.offer_id, row.get("currency") or "USD")
    nights = max(1, int(offer.nights))
    snapshot = offer.model_dump(by_alias=True)

    saved_offers = row.get("hotel_offers") or []
    saved_offer = next(
        (
            HotelOffer.model_validate(item)
            for item in saved_offers
            if isinstance(item, dict) and item.get("offerId") == offer.offer_id
        ),
        None,
    )
    trusted_name = saved_offer.name if saved_offer else None
    trusted_lat = saved_offer.lat if saved_offer else None
    trusted_lon = saved_offer.lon if saved_offer else None
    if trusted_lat is None or trusted_lon is None:
        try:
            supplier_name, supplier_lat, supplier_lon = await hotel_coordinates(
                offer.hotel_id
            )
            trusted_name = supplier_name or trusted_name
            trusted_lat = supplier_lat
            trusted_lon = supplier_lon
        except HTTPException:
            trusted_lat = trusted_lon = None

    snapshot.update(
        {
            "name": trusted_name or offer.name,
            "lat": trusted_lat,
            "lon": trusted_lon,
            "searchTotal": offer.total,
            "total": result["total"],
            "perNight": round(result["total"] / nights, 2),
            "prebookId": result["prebookId"],
            "prebookTotal": result["total"],
            "priceDifferencePercent": result.get("priceDifferencePercent"),
            "verifiedAt": result["verifiedAt"],
            "guestSummary": " · ".join(summary),
        }
    )
    hotels = selected_hotels(row)
    for index, existing in enumerate(hotels):
        if (existing.get("offerId") or existing.get("offer_id")) == offer.offer_id:
            hotels[index] = snapshot
            break
    else:
        hotels = list(hotels) + [snapshot]
    row["hotels"] = hotels
    row["hotel"] = hotels[0]
    validate_hotel_assignment(row)
    await repo.update_hotels(plan_id, hotels)
    await repo.update_hotel(plan_id, row["hotel"])
    plan = await apply_hotel_routes(row, row.get("hotel") or snapshot)
    await repo.update_plan(plan_id, plan.model_dump(by_alias=True))
    return {
        "hotel": HotelSnapshot.model_validate(row["hotel"]).model_dump(by_alias=True),
        "hotels": [
            HotelSnapshot.model_validate(h).model_dump(by_alias=True) for h in hotels
        ],
        "plan": plan.model_dump(by_alias=True),
    }


@app.post("/api/v1/plans/{plan_id}/day-hotel")
async def set_day_hotel(plan_id: str, req: DayHotelRequest):
    row = await repo.get_plan(plan_id)
    if row is not None and row.get("status") == "finalized":
        row = await repo.reset_plan_approval(plan_id)
    try:
        plan = Plan.model_validate(row.get("plan") or {})
    except Exception as exc:
        raise HTTPException(400, "The stored plan is invalid.") from exc
    day = next((item for item in plan.days if item.date == req.date), None)
    if day is None:
        raise HTTPException(400, "That date is not in this plan.")
    reference = (req.hotel_id or "").strip() or None
    if reference is not None and resolve_hotel_reference(row, reference) is None:
        raise HTTPException(400, "That hotel is not available for this plan.")
    day.hotel_id = reference
    row["plan"] = plan.model_dump(by_alias=True)
    selected = selected_hotels(row)
    if selected:
        try:
            routed = await apply_hotel_routes(row, selected[0])
            row["plan"] = routed.model_dump(by_alias=True)
        except Exception:
            pass
    saved = await repo.update_plan(plan_id, row["plan"])
    if isinstance(saved, dict) and saved.get("plan") is not None:
        return {**row, **saved}
    return row


def _booking_doc(plan_id, row, hotel, prebook_id, holder, guests, result):
    return {
        "plan_id": plan_id,
        "prebook_id": prebook_id,
        "booking_id": result["bookingId"],
        "status": result["status"],
        "hotel_id": hotel.get("hotelId"),
        "hotel_name": hotel.get("name"),
        "checkin": result.get("checkin") or row.get("start_date"),
        "checkout": result.get("checkout"),
        "currency": result.get("currency") or hotel.get("currency"),
        "price": result.get("price") or hotel.get("prebookTotal"),
        "holder": holder,
        "guests": guests,
        "payment_method": "stripe_checkout",
    }


async def _email_booking(row, hotel, saved, holder):
    nights = hotel.get("nights")
    lines = [
        f"Your booking at {saved.get('hotel_name') or hotel.get('name') or 'your hotel'} is confirmed.",
        "",
        f"Booking reference: {saved.get('booking_id')}",
        f"Status: {saved.get('status')}",
        f"Check-in: {saved.get('checkin')}"
        + (f" · Check-out: {saved.get('checkout')}" if saved.get("checkout") else ""),
    ]
    if nights:
        lines.append(f"Nights: {nights}")
    if saved.get("price"):
        lines.append(f"Total: {saved.get('price')} {saved.get('currency') or ''}".rstrip())
    lines.append(f"Guest: {holder.get('firstName', '')} {holder.get('lastName', '')}".rstrip())
    lines += ["", "This is a Travio sandbox booking made with a test card. No real charge was made." if settings.sandbox else "", "Travio"]
    await send_email(
        holder.get("email", ""),
        f"Your Travio booking — {saved.get('booking_id')}",
        "\n".join(line for line in lines if line is not None),
    )


async def _verified_hotel(plan_id: str):
    row = await repo.get_plan(plan_id)
    hotel = row.get("hotel") or {}
    prebook_id = hotel.get("prebookId")
    if not prebook_id or not hotel.get("verifiedAt"):
        raise HTTPException(409, "Verify a hotel price before paying.")
    price = hotel.get("prebookTotal") or hotel.get("total")
    currency = hotel.get("currency")
    if not isinstance(price, (int, float)) or price <= 0 or not currency:
        raise HTTPException(409, "The verified hotel price is incomplete.")
    return row, hotel, prebook_id, float(price), str(currency)


@app.post("/api/v1/plans/{plan_id}/checkout")
async def start_checkout(plan_id: str, req: CheckoutRequest, request: Request):
    row, hotel, prebook_id, price, currency = await _verified_hotel(plan_id)
    existing = await repo.confirmed_booking(plan_id, prebook_id)
    if existing:
        raise HTTPException(409, "This hotel offer is already booked on this plan.")
    session = await create_checkout(
        plan_id,
        prebook_id,
        hotel.get("name") or "",
        price,
        currency,
        public_base_url(request),
    )
    return {
        "url": session["url"],
        "sessionId": session["sessionId"],
        "amount": price,
        "currency": currency,
    }


@app.post("/api/v1/plans/{plan_id}/checkout/complete", status_code=201)
async def complete_checkout(plan_id: str, req: CheckoutCompleteRequest):
    row, hotel, prebook_id, price, currency = await _verified_hotel(plan_id)
    existing = await repo.confirmed_booking(plan_id, prebook_id)
    if existing:
        return {"booking": existing, "emailSent": False}
    holder = req.holder.model_dump(by_alias=True)
    guests = [guest.model_dump(by_alias=True) for guest in req.guests]
    payment = await authorized_payment(
        req.session_id, plan_id, prebook_id, price, currency
    )
    try:
        result = await book(prebook_id, holder, guests)
    except HTTPException:
        await cancel(payment["paymentIntentId"])
        raise
    saved = await repo.insert_booking(
        _booking_doc(plan_id, row, hotel, prebook_id, holder, guests, result)
    )
    await capture(payment["paymentIntentId"])
    email_sent = False
    try:
        await _email_booking(row, hotel, saved, holder)
        email_sent = True
    except Exception:
        email_sent = False
    return {"booking": saved, "emailSent": email_sent}


@app.get("/api/v1/plans/{plan_id}/bookings")
async def get_booking(plan_id: str):
    return {"booking": await repo.latest_booking(plan_id)}


@app.post("/api/v1/plans/{plan_id}/email")
async def email_export(plan_id: str, req: EmailExportRequest):
    row = await repo.get_plan(plan_id)
    if row.get("status") != "finalized":
        raise HTTPException(
            409,
            "This plan is not finalized. The email send is available only after the approver approves the plan.",
        )
    if req.format == "xlsx":
        data = build_xlsx(row)
        name = filename(row, "xlsx")
        mimetype = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        data = build_pdf(row)
        name = filename(row, "pdf")
        mimetype = "application/pdf"
    place = row.get("place") or "your trip"
    await send_export_email(
        req.email,
        f"Your Travio plan — {place}",
        "Your Travio plan is attached. It is the same file as the download.",
        name,
        data,
        mimetype,
    )
    return {"ok": True, "email": req.email, "format": req.format}


@app.get("/api/v1/plans/{plan_id}/exports/xlsx")
async def export_xlsx(plan_id: str):
    row = await repo.get_plan(plan_id)
    data = build_xlsx(row)
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename(row, "xlsx")}"', "Cache-Control": "no-store"},
    )


@app.get("/api/v1/plans/{plan_id}/exports/pdf")
async def export_pdf(plan_id: str):
    row = await repo.get_plan(plan_id)
    if row.get("status") != "finalized":
        raise HTTPException(
            409,
            "This plan is not finalized. The PDF download is available only after the approver approves the plan.",
        )
    data = build_pdf(row)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename(row, "pdf")}"', "Cache-Control": "no-store"},
    )
