from __future__ import annotations

from html import escape


def plan_preview_html(row: dict) -> str:
    plan = row.get("plan") or {}
    days = plan.get("days") or []
    hotels = row.get("hotels") or []
    lines = [
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>Travio plan preview</title></head><body>",
        "<h1>Travio plan preview</h1>",
        f"<p>{escape(str(row.get('place') or 'Plan'))}"
        + (f", {escape(str(row['country']))}" if row.get("country") else "")
        + "</p>",
        f"<p>{row.get('start_date') or ''} to {row.get('end_date') or ''}</p>",
    ]
    summary = plan.get("summary")
    if summary:
        lines.append(f"<p>{escape(str(summary))}</p>")
    for day in days:
        lines.append("<div>")
        lines.append(f"<p><strong>{day.get('date')}</strong></p>")
        if day.get("meals"):
            lines.append(f"<p>Meals: {escape('; '.join(day['meals']))}</p>")
        if day.get("sightseeing"):
            lines.append(f"<p>{escape(str(day['sightseeing']))}</p>")
        hotel_name = None
        for hotel in hotels:
            if hotel.get("offerId") == day.get("hotelId") or hotel.get("hotelId") == day.get("hotelId"):
                hotel_name = hotel.get("name")
                break
        if hotel_name:
            lines.append(f"<p>Hotel: {escape(str(hotel_name))}</p>")
        lines.append("</div>")
    for hotel in hotels:
        lines.append("<div>")
        lines.append(f"<p><strong>{escape(str(hotel.get('name') or 'Hotel'))}</strong></p>")
        total = hotel.get("total")
        if total:
            lines.append(f"<p>Total: {total} {escape(str(hotel.get('currency') or ''))}</p>")
        lines.append("</div>")
    lines.append("</body></html>")
    return "\n".join(lines)
