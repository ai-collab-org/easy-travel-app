from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import main as main_module
from app.config import settings
from app.main import app


def client():
    return TestClient(app)


def auth():
    return {"X-Internal-Token": settings.internal_token}


def test_approval_decision_paths_skip_internal_token(monkeypatch):
    async def fake_get_plan_by_token(token):
        return None

    monkeypatch.setattr(main_module.repo, "get_plan_by_token", fake_get_plan_by_token)
    res = client().get("/api/v1/approval/approve/unknown-token")
    assert res.status_code == 200
    assert "no longer valid" in res.text


def test_request_approval_without_approver_email(monkeypatch):
    monkeypatch.setattr(main_module.settings, "approver_email", "")
    res = client().post("/api/v1/plans/p1/approval-request", headers=auth())
    assert res.status_code == 500


def test_request_approval_unknown_plan(monkeypatch):
    monkeypatch.setattr(main_module.settings, "approver_email", "approver@example.com")
    async def fake_get_plan(plan_id):
        return None

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    res = client().post("/api/v1/plans/p1/approval-request", headers=auth())
    assert res.status_code == 404


def test_request_approval_finalized_plan(monkeypatch):
    monkeypatch.setattr(main_module.settings, "approver_email", "approver@example.com")
    async def fake_get_plan(plan_id):
        return {"id": "p1", "status": "finalized"}

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    res = client().post("/api/v1/plans/p1/approval-request", headers=auth())
    assert res.status_code == 409


def test_request_approval_success(monkeypatch):
    monkeypatch.setattr(main_module.settings, "approver_email", "approver@example.com")
    async def fake_get_plan(plan_id):
        return {"id": "p1", "place": "Paris", "start_date": "2027-01-01", "end_date": "2027-01-03", "status": "draft"}

    calls = []

    async def fake_set_request(plan_id, token):
        calls.append(("set", token))
        return {"id": plan_id}

    async def fake_send_email(*args, **kwargs):
        calls.append(("email", args))

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    monkeypatch.setattr(main_module.repo, "set_plan_approval_request", fake_set_request)
    monkeypatch.setattr(main_module, "send_approval_email", fake_send_email)
    res = client().post("/api/v1/plans/p1/approval-request", headers=auth())
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["status"] == "pending_approval"
    assert body["approver"] == main_module.settings.approver_email
    assert [c[0] for c in calls] == ["set", "email"]


def test_request_approval_email_failure_resets(monkeypatch):
    monkeypatch.setattr(main_module.settings, "approver_email", "approver@example.com")
    async def fake_get_plan(plan_id):
        return {"id": "p1", "place": "Paris", "status": "draft"}

    async def fake_set_request(plan_id, token):
        return {"id": plan_id}

    async def fake_send_email(*args, **kwargs):
        raise HTTPException(status_code=500, detail="Email sending is not configured.")

    reset_calls = []

    async def fake_reset(plan_id):
        reset_calls.append(plan_id)
        return {"id": plan_id}

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    monkeypatch.setattr(main_module.repo, "set_plan_approval_request", fake_set_request)
    monkeypatch.setattr(main_module, "send_approval_email", fake_send_email)
    monkeypatch.setattr(main_module.repo, "reset_plan_approval", fake_reset)
    res = client().post("/api/v1/plans/p1/approval-request", headers=auth())
    assert res.status_code == 500
    assert reset_calls == ["p1"]


def test_approve_decision_endpoint(monkeypatch):
    async def fake_get_plan_by_token(token):
        return {"id": "p1", "status": "pending_approval"}

    decisions = []

    async def fake_decide(plan_id, decision):
        decisions.append((plan_id, decision))
        return {"id": plan_id}

    monkeypatch.setattr(main_module.repo, "get_plan_by_token", fake_get_plan_by_token)
    monkeypatch.setattr(main_module.repo, "decide_plan_approval", fake_decide)
    res = client().get("/api/v1/approval/approve/some-token")
    assert res.status_code == 200
    assert "approved" in res.text
    assert decisions == [("p1", "approved")]


def test_export_pdf_requires_finalized(monkeypatch):
    async def fake_get_plan(plan_id):
        return {"id": "p1", "status": "draft"}

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    res = client().get("/api/v1/plans/p1/exports/pdf", headers=auth())
    assert res.status_code == 409


def test_plan_preview_endpoint(monkeypatch):
    async def fake_get_plan(plan_id):
        return {
            "id": "p1",
            "place": "Paris",
            "start_date": "2027-01-01",
            "end_date": "2027-01-03",
            "plan": {"summary": "A trip", "days": [{"date": "2027-01-01", "meals": ["Breakfast"], "sightseeing": "Museum"}]},
            "hotels": [],
        }

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    res = client().get("/api/v1/plans/p1/preview")
    assert res.status_code == 200
    assert "Travio plan preview" in res.text
    assert "A trip" in res.text


def test_email_export_requires_finalized(monkeypatch):
    async def fake_get_plan(plan_id):
        return {"id": "p1", "status": "draft"}

    monkeypatch.setattr(main_module.repo, "get_plan", fake_get_plan)
    res = client().post(
        "/api/v1/plans/p1/email",
        json={"email": "a@example.com", "format": "xlsx"},
        headers=auth(),
    )
    assert res.status_code == 409
