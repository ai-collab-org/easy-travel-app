from __future__ import annotations

from fastapi.responses import HTMLResponse

from .emailer import send_email


def approval_email_text(
    place: str,
    start: str,
    end: str,
    approve_url: str,
    reject_url: str,
    view_url: str,
) -> str:
    lines = [
        f"The plan for {place} ({start} to {end}) is ready for approval.",
        "",
        "Open the plan before deciding:",
        view_url,
        "",
        "If you approve this plan, open the link below:",
        approve_url,
        "",
        "If you reject the plan, open the link below:",
        reject_url,
        "",
        "The plan stays a draft until an approver decides.",
    ]
    return "\n".join(lines)


async def send_approval_email(
    approver_email: str,
    place: str,
    start: str,
    end: str,
    approve_url: str,
    reject_url: str,
    view_url: str,
) -> None:
    subject = f"Travio plan approval — {place}"
    body = approval_email_text(place, start, end, approve_url, reject_url, view_url)
    await send_email(approver_email, subject, body)


def decision_page(message: str) -> HTMLResponse:
    html = (
        "<!doctype html><html><head><meta charset=\"utf-8\">"
        "<title>Travio plan approval</title></head><body>"
        f"<p>{message}</p></body></html>"
    )
    return HTMLResponse(html)
