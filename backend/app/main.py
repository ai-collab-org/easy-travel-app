from __future__ import annotations

from datetime import datetime, timezone
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse
from .config import settings
from .models import CreatePlanRequest, HotelOffer, HotelSearchRequest, HotelSnapshot
from .plan_service import suggest_places, split_occupancies
from .nuitee import hotel_photos, prebook, search_offers
from .agent import run_agent, run_agent_stream
from .repo import repo
from .exports import build_pdf, build_xlsx, filename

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
    if path.startswith("/api/v1") and path not in ("/api/v1/health",):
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


@app.get("/api/v1/plans")
async def plans(limit: int = 20):
    return await repo.list_plans(max(1, min(limit, 50)))


@app.get("/api/v1/plans/{plan_id}")
async def plan(plan_id: str):
    return await repo.get_plan(plan_id)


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
    _, summary = split_occupancies(
        int(row.get("adults") or 0),
        list(row.get("children_ages") or []),
        int(row.get("rooms") or 1),
    )
    result = await prebook(offer.offer_id, row.get("currency") or "USD")
    nights = max(1, int(offer.nights))
    snapshot = offer.model_dump(by_alias=True)
    snapshot.update(
        {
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
    await repo.update_hotel(plan_id, snapshot)
    return {"hotel": HotelSnapshot.model_validate(snapshot).model_dump(by_alias=True)}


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
    data = build_pdf(row)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename(row, "pdf")}"', "Cache-Control": "no-store"},
    )
