from __future__ import annotations

import hashlib

import httpx
from fastapi import HTTPException
from .config import settings

COMPOSIO_BASE = "https://backend.composio.dev/api/v3"
GMAIL_SEND = "GMAIL_SEND_EMAIL"


def _configured() -> bool:
    return bool(settings.composio_api_key and settings.composio_connected_account_id)


def _headers() -> dict:
    return {"x-api-key": settings.composio_api_key}


async def _execute(client: httpx.AsyncClient, arguments: dict) -> None:
    payload = {
        "connected_account_id": settings.composio_connected_account_id,
        "arguments": arguments,
    }
    if settings.composio_user_id:
        payload["user_id"] = settings.composio_user_id
    res = await client.post(
        f"{COMPOSIO_BASE}/tools/execute/{GMAIL_SEND}",
        headers=_headers(),
        json=payload,
    )
    if res.status_code >= 400:
        raise HTTPException(502, "The email service could not send the message.")
    try:
        data = res.json()
    except Exception:
        raise HTTPException(502, "The email service returned an unreadable response.")
    if not data.get("successful"):
        raise HTTPException(502, "The email service reported a failed send.")


async def send_email(to: str, subject: str, body: str) -> None:
    """Plain-text email with no attachment (booking confirmation)."""
    if not _configured():
        raise HTTPException(500, "Email sending is not configured.")
    try:
        async with httpx.AsyncClient(timeout=40) as client:
            await _execute(
                client,
                {
                    "recipient_email": to,
                    "subject": subject,
                    "body": body,
                    "is_html": False,
                },
            )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(502, "The email service did not respond.")


async def send_export_email(
    to: str,
    subject: str,
    body: str,
    filename: str,
    content: bytes,
    mimetype: str,
) -> None:
    """Email with the generated export attached (upload -> presigned PUT -> send)."""
    if not _configured():
        raise HTTPException(500, "Email sending is not configured.")
    md5 = hashlib.md5(content).hexdigest()
    try:
        async with httpx.AsyncClient(timeout=90) as client:
            upload = await client.post(
                f"{COMPOSIO_BASE}/files/upload/request",
                headers=_headers(),
                json={
                    "toolkit_slug": "gmail",
                    "tool_slug": GMAIL_SEND,
                    "filename": filename,
                    "mimetype": mimetype,
                    "md5": md5,
                },
            )
            if upload.status_code >= 400:
                raise HTTPException(502, "The email service did not accept the file.")
            meta = upload.json()
            presigned = meta.get("new_presigned_url")
            key = meta.get("key")
            if not presigned or not key:
                raise HTTPException(502, "The email service did not return an upload location.")
            put_headers = {"content-type": mimetype}
            backend = (meta.get("metadata") or {}).get("storage_backend")
            if backend == "azure_blob_storage":
                put_headers["x-ms-blob-type"] = "BlockBlob"
            put = await client.put(presigned, headers=put_headers, content=content)
            if put.status_code >= 400:
                raise HTTPException(502, "The file upload to the email service failed.")
            await _execute(
                client,
                {
                    "recipient_email": to,
                    "subject": subject,
                    "body": body,
                    "is_html": False,
                    "attachment": {"name": filename, "mimetype": mimetype, "s3key": key},
                },
            )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(502, "The email service did not respond.")
