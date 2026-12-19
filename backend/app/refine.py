from __future__ import annotations

from fastapi import HTTPException
from pydantic import ValidationError

from .agent import run_agent
from .models import CreatePlanRequest, PlaceRequest, RefineRequest, RefineOverrides, RouteLocation
from .plan_service import validate_range
from .repo import repo
from .services.apply_routes import apply_hotel_routes


def _row_start_location(row: dict) -> RouteLocation:
    prefs = row.get("preferences") or {}
    start_location = prefs.get("startLocation")
    if start_location is None:
        raise ValueError("The stored plan has no starting location.")
    try:
        return RouteLocation.model_validate(start_location)
    except (ValidationError, TypeError) as exc:
        raise ValueError(f"The stored plan has an invalid starting location: {exc}") from exc


def row_to_create_request(row: dict, overrides: RefineOverrides | None = None) -> CreatePlanRequest:
    """Build a CreatePlanRequest from a stored plan row, applying overrides."""
    overrides = overrides or RefineOverrides()
    prefs = row.get("preferences") or {}
    place = row.get("place")
    if not place:
        raise ValueError("The stored plan has no destination.")
    start = overrides.start if overrides.start is not None else row.get("start_date")
    end = overrides.end if overrides.end is not None else row.get("end_date")
    interests = overrides.interests if overrides.interests is not None else (prefs.get("interests") or [])
    pace = overrides.pace if overrides.pace is not None else (prefs.get("pace") or "balanced")
    currency = overrides.currency if overrides.currency is not None else (row.get("currency") or "USD")
    return CreatePlanRequest(
        place=PlaceRequest(
            place_id=row.get("place_id") or "",
            name=place,
            country=row.get("country"),
            lat=row.get("lat"),
            lon=row.get("lon"),
            timezone=row.get("timezone"),
        ),
        start=start or "",
        end=end or "",
        start_location=_row_start_location(row),
        commute_mode=prefs.get("commuteMode") or "car",
        adults=int(row.get("adults") or 1),
        children_ages=list(row.get("children_ages") or []),
        rooms=int(row.get("rooms") or 1),
        purpose=(row.get("purpose") or "leisure"),
        interests=interests,
        pace=pace,
        nationality=row.get("nationality") or "US",
        currency=currency,
        budget_min=row.get("budget_min"),
        budget_max=row.get("budget_max"),
    )


def build_refinement_context(row: dict) -> str:
    """Compact summary of the stored plan, for the model's refinement context."""
    plan = row.get("plan") or {}
    days = plan.get("days") or []
    if not days:
        return "No days in the stored plan."
    lines = ["Previous plan (context for the refinement):"]
    for day in days:
        stops = [s.get("name") for s in (day.get("stops") or []) if isinstance(s, dict)]
        sightseeing = str(day.get("sightseeing") or "").replace("\n", " ")
        lines.append(
            f"- {day.get('date')}: meals={day.get('meals') or []}; stops={stops}; sightseeing={sightseeing[:100]}"
        )
    return "\n".join(lines)


async def refine_plan(plan_id: str, req: RefineRequest) -> dict:
    target = await repo.get_plan(plan_id)
    try:
        request = row_to_create_request(target, req.overrides)
        validate_range(request.start, request.end)
    except (ValueError, ValidationError) as exc:
        raise HTTPException(400, f"Invalid overrides: {exc}") from exc
    message = req.message.strip()
    if not message:
        raise HTTPException(400, "The refinement message must be 1 to 500 characters.")
    request.refinement = message
    request.refinement_context = build_refinement_context(target)
    row = await run_agent(request)
    if target.get("hotel") and not row.get("hotel"):
        row["hotel"] = target["hotel"]
    target_hotels = target.get("hotels")
    if not isinstance(target_hotels, list) and target.get("hotel"):
        target_hotels = [target["hotel"]]
    if not isinstance(target_hotels, list):
        target_hotels = []
    if target_hotels:
        row["hotels"] = target_hotels
    if row.get("hotels"):
        await repo.update_hotels(row["id"], row["hotels"])
        if row.get("hotel"):
            await repo.update_hotel(row["id"], row["hotel"])
    from .hotels import validate_hotel_assignment
    validate_hotel_assignment(row)
    if row.get("hotel"):
        plan = await apply_hotel_routes(row, row.get("hotel"))
        row["plan"] = plan.model_dump(by_alias=True)
        await repo.update_plan(row["id"], row["plan"])
    chat = list(target.get("chat") or [])
    chat.append({"role": "user", "text": message})
    plan_data = row.get("plan") or {}
    summary = str(plan_data.get("summary") or "Plan updated")
    chat.append({"role": "assistant", "text": summary, "planId": row["id"]})
    await repo.set_chat(row["id"], chat)
    return {"id": row["id"], "plan": row}
