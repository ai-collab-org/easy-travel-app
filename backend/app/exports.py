from __future__ import annotations

from io import BytesIO
from datetime import datetime
import httpx
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from .config import settings
from .nuitee import allowed_photo

NAVY = HexColor("#0B2A4A")
ROYAL = HexColor("#1F5FA8")
GOLD = HexColor("#E8A33D")
INK = HexColor("#142033")
MUTED = HexColor("#5C6675")
PAPER = HexColor("#F7F6F2")
DANGER = HexColor("#B42318")


def _weather(day: dict) -> str:
    weather = day.get("weather")
    if not weather:
        return "Weather information is not available for these dates"
    return f"{weather.get('tmin', '')}–{weather.get('tmax', '')} °C, code {weather.get('code', '')}"


def _money(amount: float, currency: str, decimals: int = 0) -> str:
    return f"{currency} {amount:,.{decimals}f}"


def _travellers(row: dict) -> str:
    ages = row.get("children_ages") or []
    child = f", {len(ages)} children (ages {', '.join(map(str, ages))})" if ages else ""
    return f"{row.get('adults', 0)} adults{child}, {row.get('rooms', 1)} room(s)"


def _hotel_lines(row: dict) -> list[str]:
    from .hotels import selected_hotels

    hotels = selected_hotels(row)
    if not hotels:
        return ["No hotel selected yet. Search live hotels in the app."]
    lines: list[str] = []
    for hotel in hotels:
        lines.extend([
            f"Hotel: {hotel.get('name')} · {hotel.get('stars') or ''} stars · {hotel.get('rating') or ''}/10",
            hotel.get("address") or "Address not supplied",
            f"Room: {hotel.get('roomName')} · {_travellers(row)}",
            f"Price: {_money(hotel.get('total', 0), row.get('currency', 'USD'), 2)} total · "
            f"about {_money(hotel.get('perNight', 0), row.get('currency', 'USD'), 2)} per night",
            "Price verified with the hotel." if hotel.get("verifiedAt") else "Live price, not yet verified.",
        ])
    return lines


def filename(row: dict, ext: str) -> str:
    place = "".join(ch if ch.isalnum() else "-" for ch in (row.get("place") or "trip").lower()).strip("-")[:40]
    return f"travio-{place}-{row.get('start_date', '')}.{ext}"


def build_xlsx(row: dict) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "Itinerary"
    widths = [6, 13, 34, 25, 22, 25, 56]
    for i, width in enumerate(widths, 1):
        ws.column_dimensions[chr(64 + i)].width = width
    ws.merge_cells("A1:G1")
    ws["A1"] = f"Travio — {row.get('place')}{', ' + row['country'] if row.get('country') else ''}"
    ws["A1"].font = Font(size=18, bold=True, color="0B2A4A")
    ws.merge_cells("A2:G2")
    ws["A2"] = f"{row.get('start_date')} to {row.get('end_date')} · {_travellers(row)}"
    ws["A2"].font = Font(size=11, color="5C6675")
    currency = row.get("currency", "USD")
    hotel_lines = _hotel_lines(row)
    for i, line in enumerate(hotel_lines, 5):
        ws.merge_cells(f"A{i}:G{i}")
        cell = ws[f"A{i}"]
        cell.value = line
        cell.font = Font(size=10, color="142033" if i < 7 else "5C6675")
        cell.alignment = Alignment(wrap_text=True)
    note_row = 5 + len(hotel_lines) + 1
    ws.merge_cells(f"A{note_row}:G{note_row}")
    ws[f"A{note_row}"] = (
        f"Daily figures are estimates per person per day in {currency}, meals and local transport only, "
        "excluding the hotel. Hotel prices are live supplier prices. A booking exists only after payment and traveller details."
    )
    ws[f"A{note_row}"].font = Font(size=10, italic=True, color="5C6675")
    heads = ["Day", "Date", "Meals", "Travel time", f"Est. daily spend, {currency} per person (excl. hotel)", "Weather", "Sightseeing"]
    head_row = note_row + 1
    for i, head in enumerate(heads, 1):
        cell = ws.cell(row=head_row, column=i, value=head)
        cell.font = Font(bold=True, color="FFFFFF", size=10)
        cell.fill = PatternFill("solid", fgColor="0B2A4A")
        cell.alignment = Alignment(wrap_text=True, vertical="center")
    ws.row_dimensions[head_row].height = 34
    for index, day in enumerate((row.get("plan") or {}).get("days") or [], 1):
        r = head_row + index
        values = [index, day.get("date"), "; ".join(day.get("meals") or []), day.get("travelTime"), day.get("cost", 0), _weather(day), day.get("sightseeing")]
        for col, value in enumerate(values, 1):
            cell = ws.cell(row=r, column=col, value=value)
            cell.alignment = Alignment(wrap_text=True, vertical="top")
        ws.cell(row=r, column=5).number_format = f'"{currency}" #,##0'
    notes = wb.create_sheet("Notes")
    notes.column_dimensions["A"].width = 120
    lines = [
        "Notes",
        "",
        f"Summary: {(row.get('plan') or {}).get('summary', '')}",
        "",
        f"Daily costs are estimates for one person for that day in {currency}, meals and local transport only. They exclude the hotel and are not a quote or a booking price.",
        "Hotel photos are supplier photos and are not included in this file.",
        "Sightseeing and meals are generated suggestions, not verified information.",
        "Weather is live only for the forecast window. Days outside it say: Weather information is not available for these dates.",
        "A booking exists only if you paid and completed the traveller details. No offer IDs or hotel links are included.",
        "Sandbox rates — test bookings only." if settings.sandbox else "",
        "Weather data by Open-Meteo / MET Norway (CC BY 4.0). Hotel data and photos by Nuitee.",
    ]
    for i, line in enumerate((line for line in lines if line != ""), 1):
        cell = notes.cell(row=i, column=1, value=line)
        cell.alignment = Alignment(wrap_text=True)
        if i == 1:
            cell.font = Font(bold=True, size=14)
    out = BytesIO()
    wb.save(out)
    return out.getvalue()


def _wrap(text: str, font: str, size: float, max_width: float) -> list[str]:
    from reportlab.pdfbase.pdfmetrics import stringWidth
    words = str(text).split()
    lines, current = [], ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if stringWidth(candidate, font, size) <= max_width:
            current = candidate
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines or [""]


def build_pdf(row: dict) -> bytes:
    out = BytesIO()
    pdf = canvas.Canvas(out, pagesize=A4)
    width, height = A4
    margin = 48
    currency = row.get("currency", "USD")
    y = height - margin

    def draw_footer():
        pdf.setFont("Helvetica", 7)
        pdf.setFillColor(MUTED)
        pdf.drawString(margin, margin + 22, "Daily costs are estimates, excluding the hotel. Hotel prices are live supplier prices; a booking needs payment and traveller details.")
        pdf.drawString(margin, margin + 13, "Travio · Booking happens only after payment. Weather by Open-Meteo / MET Norway (CC BY 4.0). Hotel photos: Nuitee." + (" Sandbox rates — test bookings only." if settings.sandbox else ""))

    def new_page():
        nonlocal y
        draw_footer()
        pdf.showPage()
        y = height - margin

    def text(value: str, size: float = 10, color=INK, bold: bool = False, indent: float = 0):
        nonlocal y
        font = "Helvetica-Bold" if bold else "Helvetica"
        for line in _wrap(value, font, size, width - 2 * margin - indent):
            if y < margin + 70:
                new_page()
            pdf.setFont(font, size)
            pdf.setFillColor(color)
            pdf.drawString(margin + indent, y, line)
            y -= size * 1.45

    pdf.setFillColor(NAVY)
    pdf.rect(0, height - 120, width, 120, fill=1, stroke=0)
    pdf.setFillColor(white)
    pdf.setFont("Helvetica-Bold", 11)
    pdf.drawString(margin, height - 56, "Travio")
    pdf.setFont("Helvetica-Bold", 24)
    title = f"{row.get('place')}{', ' + row['country'] if row.get('country') else ''}"
    pdf.drawString(margin, height - 86, title)
    y = height - 150

    text(f"{row.get('start_date')} to {row.get('end_date')}", 11, MUTED)
    text(_travellers(row), 11, MUTED)
    text(row.get("preference") or "", 10, MUTED)
    y -= 8
    text((row.get("plan") or {}).get("summary", ""), 11)
    y -= 10
    from .hotels import day_hotel_id, item_ids, selected_hotels

    hotels = selected_hotels(row)
    text("Your hotels" if len(hotels) > 1 else "Your hotel", 13, NAVY, True)
    hotel_by_day_id: dict[str, tuple[str, bool]] = {}
    if hotels:
        for selected in hotels:
            for key in item_ids(selected):
                hotel_by_day_id[key] = (str(selected.get("name") or "Hotel"), True)
        for offer in row.get("hotel_offers") or []:
            if not isinstance(offer, dict):
                continue
            for key in item_ids(offer):
                hotel_by_day_id.setdefault(
                    key, (str(offer.get("name") or "Hotel"), False)
                )

        for index, hotel in enumerate(hotels):
            if y < margin + 155:
                new_page()
            if index > 0:
                y -= 8
            photo_drawn = False
            if hotel.get("photoUrl") and allowed_photo(hotel.get("photoUrl")):
                try:
                    with httpx.Client(timeout=6) as client:
                        res = client.get(hotel["photoUrl"])
                    if res.status_code == 200:
                        img = ImageReader(BytesIO(res.content))
                        pdf.drawImage(img, margin, y - 100, width=150, height=100, preserveAspectRatio=True, anchor="sw")
                        photo_drawn = True
                except Exception:
                    photo_drawn = False
            tx = margin + 165 if photo_drawn else margin
            ty = y
            pdf.setFillColor(INK)
            pdf.setFont("Helvetica-Bold", 12)
            for line in _wrap(str(hotel.get("name") or "Hotel"), "Helvetica-Bold", 12, width - 2 * margin - (165 if photo_drawn else 0)):
                pdf.drawString(tx, ty, line)
                ty -= 15
            stars = hotel.get("stars")
            rating = hotel.get("rating")
            meta = " · ".join(
                part
                for part in (
                    f"{stars} stars" if stars else "",
                    f"{rating}/10" if rating else "",
                )
                if part
            )
            if meta:
                ty -= 1
                pdf.setFont("Helvetica", 9)
                pdf.setFillColor(MUTED)
                pdf.drawString(tx, ty, meta)
                ty -= 12
            pdf.setFont("Helvetica", 9)
            pdf.setFillColor(MUTED)
            if hotel.get("address"):
                for line in _wrap(str(hotel["address"]), "Helvetica", 9, width - 2 * margin - (165 if photo_drawn else 0)):
                    pdf.drawString(tx, ty, line)
                    ty -= 12
            pdf.setFillColor(INK)
            pdf.setFont("Helvetica-Bold", 10)
            price_line = (
                f"{_money(hotel.get('total', 0), currency, 2)} total · about "
                f"{_money(hotel.get('perNight', 0), currency, 2)} per night"
            )
            for line in _wrap(price_line, "Helvetica-Bold", 10, width - 2 * margin - (165 if photo_drawn else 0)):
                pdf.drawString(tx, ty, line)
                ty -= 14
            pdf.setFont("Helvetica", 8)
            pdf.setFillColor(MUTED)
            pdf.drawString(tx, ty, "Price verified with the hotel." if hotel.get("verifiedAt") else "Live price, not yet verified.")
            ty -= 14
            y = min(ty - 20, y - 115) if photo_drawn else ty - 20
            if not photo_drawn:
                pdf.setFillColor(PAPER)
                pdf.rect(margin, y - 20, width - 2 * margin, 20, fill=1, stroke=0)
                pdf.setFillColor(MUTED)
                pdf.setFont("Helvetica", 8)
                pdf.drawString(margin + 8, y - 14, "Hotel photo unavailable")
                y -= 30
            text(f"Room: {hotel.get('roomName', '')}", 9, MUTED)
            hotel_keys = item_ids(hotel)
            stay_days = []
            for day_index, day in enumerate((row.get("plan") or {}).get("days") or [], 1):
                if day_hotel_id(day) in hotel_keys:
                    stay_days.append(f"Day {day_index} ({day.get('date')})")
            if stay_days:
                text(f"Stay on: {', '.join(stay_days)}", 8, MUTED)
            if settings.sandbox:
                text("Sandbox rates — test bookings only", 9, DANGER, True)
    else:
        text("No hotel selected yet. Search live hotels in the app.", 10, MUTED)
    y -= 12

    for index, day in enumerate((row.get("plan") or {}).get("days") or [], 1):
        if y < margin + 150:
            new_page()
        pdf.setFillColor(ROYAL)
        pdf.rect(margin, y - 18, width - 2 * margin, 18, fill=1, stroke=0)
        pdf.setFillColor(white)
        pdf.setFont("Helvetica-Bold", 9)
        pdf.drawString(margin + 8, y - 13, f"{index:02d} · {day.get('date')}")
        y -= 30
        stay = hotel_by_day_id.get(day_hotel_id(day) or "")
        if stay:
            stay_text = (
                f"Stay: {stay[0]}"
                if stay[1]
                else f"Stay: {stay[0]} (not selected yet)"
            )
            text(stay_text, 9, NAVY if stay[1] else DANGER, True)
        text(_weather(day), 9, DANGER if not day.get("weather") else NAVY, True)
        text(f"Meals: {'; '.join(day.get('meals') or [])}", 9)
        text(f"Moving around: {day.get('travelTime', '')}", 9)
        text(f"Estimated daily spend: {_money(day.get('cost', 0), currency)} per person, excluding hotel", 9)
        text(f"The day: {day.get('sightseeing', '')}", 9)
        y -= 10

    draw_footer()
    pdf.save()
    return out.getvalue()
