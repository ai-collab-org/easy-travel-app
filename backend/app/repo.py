from __future__ import annotations

from datetime import datetime, timezone

import httpx
from fastapi import HTTPException
from .config import settings
from .hotels import ensure_offer_places


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class PlansRepo:
    def __init__(self):
        self.base = f"{settings.supabase_url.rstrip('/')}/rest/v1/plans"
        self.bookings_base = f"{settings.supabase_url.rstrip('/')}/rest/v1/bookings"
        self.headers = {
            "apikey": settings.supabase_key,
            "Authorization": f"Bearer {settings.supabase_key}",
            "Content-Type": "application/json",
        }

    async def list_plans(self, limit: int = 20) -> list[dict]:
        params = {
            "select": "*",
            "order": "created_at.desc,id.desc",
            "limit": str(limit),
        }
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.get(self.base, headers=self.headers, params=params)
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase read failed: {res.text[:180]}")
        rows = res.json()
        for row in rows:
            if isinstance(row, dict):
                await ensure_offer_places(row)
        return rows

    async def get_plan(self, plan_id: str) -> dict:
        params = {"select": "*", "id": f"eq.{plan_id}", "limit": "1"}
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.get(self.base, headers=self.headers, params=params)
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase read failed: {res.text[:180]}")
        rows = res.json()
        if not rows:
            raise HTTPException(404, "Plan not found.")
        if isinstance(rows[0], dict):
            await ensure_offer_places(rows[0])
        return rows[0]

    async def insert_plan(self, doc: dict) -> dict:
        headers = {**self.headers, "Prefer": "return=representation"}
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.post(self.base, headers=headers, json=doc)
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase insert failed: {res.text[:180]}")
        rows = res.json()
        if not rows:
            raise HTTPException(502, "Supabase did not return the saved plan.")
        return rows[0]

    async def insert_booking(self, doc: dict) -> dict:
        headers = {**self.headers, "Prefer": "return=representation"}
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.post(self.bookings_base, headers=headers, json=doc)
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase booking insert failed: {res.text[:180]}")
        rows = res.json()
        if not rows:
            raise HTTPException(502, "Supabase did not return the saved booking.")
        return rows[0]

    async def latest_booking(self, plan_id: str) -> dict | None:
        params = {
            "select": "*",
            "plan_id": f"eq.{plan_id}",
            "order": "created_at.desc",
            "limit": "1",
        }
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.get(self.bookings_base, headers=self.headers, params=params)
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase booking read failed: {res.text[:180]}")
        rows = res.json()
        return rows[0] if rows else None

    async def confirmed_booking(self, plan_id: str, prebook_id: str) -> dict | None:
        params = {
            "select": "*",
            "plan_id": f"eq.{plan_id}",
            "prebook_id": f"eq.{prebook_id}",
            "booking_id": "not.is.null",
            "order": "created_at.desc",
            "limit": "1",
        }
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.get(self.bookings_base, headers=self.headers, params=params)
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase booking read failed: {res.text[:180]}")
        rows = res.json()
        return rows[0] if rows else None

    async def update_hotel(self, plan_id: str, hotel: dict) -> dict:
        params = {"id": f"eq.{plan_id}"}
        headers = {**self.headers, "Prefer": "return=representation"}
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.patch(
                self.base, headers=headers, params=params, json={"hotel": hotel}
            )
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase update failed: {res.text[:180]}")
        rows = res.json()
        if not rows:
            raise HTTPException(404, "Plan not found.")
        return rows[0]

    async def update_hotels(self, plan_id: str, hotels: list[dict]) -> dict:
        params = {"id": f"eq.{plan_id}"}
        headers = {**self.headers, "Prefer": "return=representation"}
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.patch(
                self.base, headers=headers, params=params, json={"hotels": hotels}
            )
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase update failed: {res.text[:180]}")
        rows = res.json()
        if not rows:
            raise HTTPException(404, "Plan not found.")
        return rows[0]

    async def update_plan(self, plan_id: str, plan: dict) -> dict:
        params = {"id": f"eq.{plan_id}"}
        headers = {**self.headers, "Prefer": "return=representation"}
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.patch(
                self.base, headers=headers, params=params, json={"plan": plan}
            )
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase update failed: {res.text[:180]}")
        rows = res.json()
        if not rows:
            raise HTTPException(404, "Plan not found.")
        return rows[0]

    async def set_chat(self, plan_id: str, chat: list[dict]) -> dict:
        params = {"id": f"eq.{plan_id}"}
        headers = {**self.headers, "Prefer": "return=representation"}
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.patch(
                self.base, headers=headers, params=params, json={"chat": chat}
            )
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase update failed: {res.text[:180]}")
        rows = res.json()
        if not rows:
            raise HTTPException(404, "Plan not found.")
        return rows[0]

    async def _patch_plan(self, plan_id: str, updates: dict) -> dict:
        params = {"id": f"eq.{plan_id}"}
        headers = {**self.headers, "Prefer": "return=representation"}
        async with httpx.AsyncClient(timeout=20) as client:
            res = await client.patch(
                self.base, headers=headers, params=params, json=updates
            )
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase update failed: {res.text[:180]}")
        rows = res.json()
        if not rows:
            raise HTTPException(404, "Plan not found.")
        return rows[0]

    async def get_plan_by_token(self, token: str) -> dict | None:
        params = {"select": "*", "approval_token": f"eq.{token}", "limit": "1"}
        async with httpx.AsyncClient(timeout=15) as client:
            res = await client.get(self.base, headers=self.headers, params=params)
        if res.status_code >= 400:
            raise HTTPException(502, f"Supabase read failed: {res.text[:180]}")
        rows = res.json()
        if not rows:
            return None
        return rows[0]

    async def set_plan_approval_request(self, plan_id: str, token: str) -> dict:
        row = await self.get_plan(plan_id)
        if row is None:
            raise HTTPException(404, "Plan not found.")
        now = _now_iso()
        log = list(row.get("approval_log") or [])
        log.append({"requested_at": now})
        updates = {
            "status": "pending_approval",
            "approval_token": token,
            "approval_requested_at": now,
            "approval_decision": None,
            "approval_decided_at": None,
            "approval_log": log,
        }
        return await self._patch_plan(plan_id, updates)

    async def decide_plan_approval(self, plan_id: str, decision: str) -> dict:
        row = await self.get_plan(plan_id)
        if row is None:
            raise HTTPException(404, "Plan not found.")
        if row.get("status") != "pending_approval":
            raise HTTPException(409, "This plan is not waiting for approval.")
        now = _now_iso()
        log = list(row.get("approval_log") or [])
        log.append({"decided": decision, "decided_at": now})
        updates = {
            "status": "finalized" if decision == "approved" else "draft",
            "approval_token": None,
            "approval_decision": decision,
            "approval_decided_at": now,
            "approval_log": log,
        }
        return await self._patch_plan(plan_id, updates)

    async def reset_plan_approval(self, plan_id: str) -> dict:
        row = await self.get_plan(plan_id)
        if row is None:
            raise HTTPException(404, "Plan not found.")
        if row.get("status") != "finalized":
            return row
        now = _now_iso()
        log = list(row.get("approval_log") or [])
        log.append({"reset_to_draft": True, "at": now})
        updates = {
            "status": "draft",
            "approval_token": None,
            "approval_decision": None,
            "approval_decided_at": None,
            "approval_log": log,
        }
        return await self._patch_plan(plan_id, updates)


repo = PlansRepo()
