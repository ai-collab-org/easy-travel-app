import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { WEATHER_MISSING } from "./plan.ts";
import type { PlanRow } from "./screen.ts";
import { countryName, interestLabel } from "./options.ts";
import { isAllowedPhotoUrl, type HotelSnapshot } from "./hotel.ts";
import { amountLabel, isCurrency } from "./money.ts";

const WMO: Record<number, string> = {
  0: "Clear",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Heavy drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  80: "Showers",
  81: "Showers",
  82: "Heavy showers",
  95: "Thunderstorm",
  96: "Thunderstorm, hail",
  99: "Thunderstorm, hail",
};

function weatherText(day: PlanRow["plan"]["days"][number]): string {
  if (!day.weather) return WEATHER_MISSING;
  const label = WMO[day.weather.code] ?? "Weather";
  const precip =
    day.weather.precip === null ? "" : `, ${day.weather.precip}% rain`;
  return `${label}, ${Math.round(day.weather.tmin)}–${Math.round(
    day.weather.tmax,
  )} °C${precip}`;
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export function exportFilename(row: PlanRow, ext: "xlsx" | "pdf"): string {
  return `easy-travel-${slug(row.place)}-${row.start_date}.${ext}`;
}

function travellers(row: PlanRow): string {
  const adults = `${row.adults} ${row.adults === 1 ? "adult" : "adults"}`;
  const children = row.children_ages.length
    ? `, ${row.children_ages.length} ${
        row.children_ages.length === 1 ? "child" : "children"
      } (ages ${row.children_ages.join(", ")})`
    : "";
  return `${adults}${children}, ${row.rooms} ${
    row.rooms === 1 ? "room" : "rooms"
  }`;
}

function hotelLinesFor(hotel: HotelSnapshot, travellerText: string): string[] {
  const verified = hotel.verifiedAt
    ? `Price verified with the hotel at ${new Date(hotel.verifiedAt)
        .toISOString()
        .slice(0, 16)
        .replace("T", " ")} UTC.`
    : `Live price searched at ${new Date(hotel.searchedAt)
        .toISOString()
        .slice(0, 16)
        .replace("T", " ")} UTC. Not yet verified.`;
  const taxes = hotel.taxes
    .filter((tax) => tax.amount !== null)
    .slice(0, 3)
    .map((tax) => {
      const currency = isCurrency(tax.currency)
        ? tax.currency
        : hotel.currency;
      return `${tax.description}${tax.included ? " (included)" : ""}: ${
        amountLabel(tax.amount ?? 0, currency, 2)
      }`;
    })
    .join("; ");
  return [
    `Hotel: ${hotel.name}${hotel.stars ? ` · ${hotel.stars} stars` : ""}${
      hotel.rating ? ` · ${hotel.rating}/10` : ""
    }`,
    hotel.address || "Address not supplied",
    `Room: ${hotel.roomName} · ${travellerText}`,
    `Price: ${amountLabel(hotel.total, hotel.currency, 2)} total for ${
      hotel.nights
    } ${hotel.nights === 1 ? "night" : "nights"} · about ${amountLabel(
      hotel.perNight,
      hotel.currency,
      2,
    )} per night`,
    taxes || "Taxes and fees as returned by the hotel supplier.",
    verified,
  ];
}

function hotelLines(row: PlanRow): string[] {
  const hotels = row.hotels ?? (row.hotel ? [row.hotel] : []);
  if (!hotels.length) {
    return ["No hotel selected yet. Search live hotels in the app."];
  }
  return hotels.flatMap((hotel) => hotelLinesFor(hotel, travellers(row)));
}

const SANDBOX =
  (process.env.HOTEL_API_KEY ?? "").trim().startsWith("sand_");

function sandboxLine(): string {
  return SANDBOX ? "Sandbox rates — test bookings only." : "";
}

function preferenceText(row: PlanRow): string {
  const interests = (row.preferences?.interests ?? []).map(interestLabel);
  const pace = row.preferences?.pace;
  return [
    row.purpose === "work" ? "Work trip" : "Leisure trip",
    interests.length ? interests.join(", ") : "no specific interests",
    pace ? `${pace} pace` : "",
    row.nationality ? `nationality ${countryName(row.nationality)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export async function buildWorkbook(row: PlanRow): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Easy Travel AI Agent App";
  wb.created = new Date();

  const sheet = wb.addWorksheet("Itinerary", {
    views: [{ state: "frozen", ySplit: 12 }],
  });
  sheet.columns = [
    { width: 6 },
    { width: 12 },
    { width: 34 },
    { width: 24 },
    { width: 20 },
    { width: 24 },
    { width: 56 },
  ];

  sheet.mergeCells("A1:G1");
  const title = sheet.getCell("A1");
  title.value = `Easy Travel — ${row.place}${
    row.country ? `, ${row.country}` : ""
  }`;
  title.font = { size: 18, bold: true, color: { argb: "FF0B1220" } };

  sheet.mergeCells("A2:G2");
  sheet.getCell("A2").value = `${row.start_date} to ${row.end_date} · ${travellers(
    row,
  )}`;
  sheet.getCell("A2").font = { size: 11, color: { argb: "FF5A6371" } };

  sheet.mergeCells("A3:G3");
  sheet.getCell("A3").value = preferenceText(row);
  sheet.getCell("A3").font = { size: 11, color: { argb: "FF5A6371" } };

  hotelLines(row).forEach((line, i) => {
    const r = 5 + i;
    sheet.mergeCells(`A${r}:G${r}`);
    const cell = sheet.getCell(`A${r}`);
    cell.value = line;
    cell.font = { size: 10, color: { argb: i < 2 ? "FF0B1220" : "FF5A6371" } };
    cell.alignment = { wrapText: true };
  });

  sheet.mergeCells("A11:G11");
  sheet.getCell("A11").value =
    `Daily figures are estimates per person per day in ${row.currency}, meals and local transport only, excluding the hotel. Hotel prices are live supplier prices in ${
      row.hotel?.currency ?? row.currency
    }. A booking exists only after payment and traveller details.`;
  sheet.getCell("A11").font = {
    size: 10,
    italic: true,
    color: { argb: "FF5A6371" },
  };

  const headRow = sheet.getRow(12);
  const heads = [
    "Day",
    "Date",
    "Meals",
    "Travel time",
    `Est. daily spend, ${row.currency} per person (excl. hotel)`,
    "Weather",
    "Sightseeing",
  ];
  heads.forEach((value, i) => {
    const cell = headRow.getCell(i + 1);
    cell.value = value;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1D3FB8" },
    };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
  headRow.height = 34;

  row.plan.days.forEach((day, i) => {
    const r = sheet.addRow([
      i + 1,
      day.date,
      day.meals.join("; "),
      day.travelTime,
      day.cost,
      weatherText(day),
      day.sightseeing,
    ]);
    r.alignment = { vertical: "top", wrapText: true };
    r.getCell(5).numFmt = '"$"#,##0';
    if (i % 2 === 1) {
      r.eachCell((cell) => {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF3F2EC" },
        };
      });
    }
  });

  const notes = wb.addWorksheet("Notes");
  notes.columns = [{ width: 120 }];
  const hotel = row.hotel;
  const lines = [
    "Notes",
    "",
    `Summary: ${row.plan.summary}`,
    "",
    `Daily costs are estimates for one person for that day in ${row.currency}, meals and local transport only. They exclude the hotel and are not a quote or a booking price.`,
    hotel
      ? `Hotel: ${hotel.name} · ${amountLabel(
          hotel.total,
          hotel.currency,
          2,
        )} total for ${hotel.nights} ${
          hotel.nights === 1 ? "night" : "nights"
        } · about ${amountLabel(hotel.perNight, hotel.currency, 2)} per night. ${
          hotel.verifiedAt ? "Price verified with the supplier." : "Not yet verified."
        }`
      : "No hotel selected. Search live hotels in the app.",
    "Hotel photos are supplier photos and are not included in this file.",
    "Sightseeing and meals are generated suggestions, not verified information. Opening hours may be wrong or out of date.",
    "Weather is live only for the forecast window. Days outside it say: " +
      WEATHER_MISSING +
      ".",
    "A booking exists only if you paid and completed the traveller details. No offer IDs or hotel links are included.",
    sandboxLine(),
    "Weather data by Open-Meteo (CC BY 4.0). Hotel data and photos by Nuitee.",
    `Generated ${new Date(row.created_at).toISOString().slice(0, 10)}. Source: AI generation.`,
  ].filter((line) => line !== "");
  lines.forEach((line, i) => {
    const cell = notes.getCell(`A${i + 1}`);
    cell.value = line;
    cell.alignment = { wrapText: true };
    if (i === 0) cell.font = { bold: true, size: 14 };
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

function clean(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00a0/g, " ")
    .replace(/[^\x09\x0A\x20-\x7E\u00A0-\u00FF]/g, "");
}

function wrap(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const words = clean(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      line = next;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const PAGE = { width: 595.28, height: 841.89, margin: 48 };
const BRAND = rgb(0.113, 0.247, 0.722);
const DEEP = rgb(0.071, 0.161, 0.498);
const INK = rgb(0.043, 0.071, 0.125);
const MUTED = rgb(0.353, 0.388, 0.443);
const PAPER = rgb(0.965, 0.961, 0.945);

export async function buildPdf(row: PlanRow): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pages: PDFPage[] = [];

  let page = pdf.addPage([PAGE.width, PAGE.height]);
  pages.push(page);
  let y = PAGE.height - PAGE.margin;

  const newPage = () => {
    page = pdf.addPage([PAGE.width, PAGE.height]);
    pages.push(page);
    y = PAGE.height - PAGE.margin;
  };

  const ensure = (needed: number) => {
    if (y - needed < PAGE.margin + 64) newPage();
  };

  const text = (
    value: string,
    size: number,
    options: { bold?: boolean; color?: ReturnType<typeof rgb>; x?: number; width?: number } = {},
  ) => {
    const font = options.bold ? bold : regular;
    const width = options.width ?? PAGE.width - PAGE.margin * 2;
    for (const line of wrap(value, font, size, width)) {
      ensure(size * 1.45);
      page.drawText(line, {
        x: options.x ?? PAGE.margin,
        y,
        size,
        font,
        color: options.color ?? INK,
      });
      y -= size * 1.45;
    }
  };

  // Cover band
  page.drawRectangle({
    x: 0,
    y: PAGE.height - 132,
    width: PAGE.width,
    height: 132,
    color: DEEP,
  });
  page.drawText("Easy Travel", {
    x: PAGE.margin,
    y: PAGE.height - 62,
    size: 11,
    font: bold,
    color: rgb(0.72, 0.78, 0.95),
  });
  const title = clean(`${row.place}${row.country ? `, ${row.country}` : ""}`);
  page.drawText(title, {
    x: PAGE.margin,
    y: PAGE.height - 96,
    size: 26,
    font: bold,
    color: rgb(1, 1, 1),
  });
  y = PAGE.height - 158;

  text(`${row.start_date} to ${row.end_date}`, 11, { color: MUTED });
  text(travellers(row), 11, { color: MUTED });
  text(preferenceText(row), 10, { color: MUTED });
  y -= 6;

  text(row.plan.summary, 11);
  y -= 10;

  // Hotel block
  text("Your hotel", 13, { bold: true, color: DEEP });
  if (row.hotel) {
    const hotel = row.hotel;
    let photoDrawn = false;
    if (hotel.photoUrl && isAllowedPhotoUrl(hotel.photoUrl)) {
      try {
        const res = await fetch(hotel.photoUrl, {
          signal: AbortSignal.timeout(5000),
          cache: "no-store",
        });
        if (res.ok) {
          const bytes = new Uint8Array(await res.arrayBuffer());
          const type = res.headers.get("content-type") ?? "";
          const image = type.includes("png")
            ? await pdf.embedPng(bytes)
            : await pdf.embedJpg(bytes);
          const boxW = 150;
          const boxH = 100;
          ensure(boxH + 12);
          const scaled = image.scaleToFit(boxW, boxH);
          page.drawImage(image, {
            x: PAGE.margin,
            y: y - boxH,
            width: scaled.width,
            height: scaled.height,
          });
          photoDrawn = true;
        }
      } catch {
        photoDrawn = false;
      }
    }
    const startY = y;
    const textX = photoDrawn ? PAGE.margin + 162 : PAGE.margin;
    const textW = PAGE.width - textX - PAGE.margin;
    y = startY;
    const hotelName = clean(
      `${hotel.name}${hotel.stars ? ` · ${hotel.stars} stars` : ""}${
        hotel.rating ? ` · ${hotel.rating}/10` : ""
      }`,
    );
    page.drawText(hotelName, {
      x: textX,
      y,
      size: 12,
      font: bold,
      color: INK,
    });
    y -= 16;
    if (hotel.address) {
      for (const line of wrap(hotel.address, regular, 9, textW).slice(0, 2)) {
        page.drawText(line, { x: textX, y, size: 9, font: regular, color: MUTED });
        y -= 12;
      }
    }
    page.drawText(
      clean(
        `${amountLabel(hotel.total, hotel.currency, 2)} total · about ${amountLabel(
          hotel.perNight,
          hotel.currency,
          2,
        )} per night · ${hotel.nights} ${
          hotel.nights === 1 ? "night" : "nights"
        }`,
      ),
      { x: textX, y, size: 10, font: bold, color: INK },
    );
    y -= 14;
    const verified = hotel.verifiedAt
      ? `Price verified with the supplier at ${new Date(hotel.verifiedAt)
          .toISOString()
          .slice(0, 16)
          .replace("T", " ")} UTC.`
      : "Live price, not yet verified. Verify it in the app before relying on it.";
    for (const line of wrap(verified, regular, 8, textW).slice(0, 2)) {
      page.drawText(line, { x: textX, y, size: 8, font: regular, color: MUTED });
      y -= 10;
    }
    if (photoDrawn) {
      y = Math.min(y, startY - 100) - 8;
    } else {
      ensure(26);
      page.drawRectangle({
        x: PAGE.margin,
        y: y - 22,
        width: PAGE.width - PAGE.margin * 2,
        height: 22,
        color: PAPER,
      });
      page.drawText("Hotel photo unavailable", {
        x: PAGE.margin + 8,
        y: y - 15,
        size: 8,
        font: regular,
        color: MUTED,
      });
      y -= 32;
    }
    text(`Room: ${hotel.roomName}`, 9, { color: MUTED });
    const taxes = hotel.taxes
      .filter((tax) => tax.amount !== null)
      .slice(0, 3)
      .map((tax) => {
        const currency = isCurrency(tax.currency)
          ? tax.currency
          : hotel.currency;
        return `${tax.description}${tax.included ? " (included)" : ""}: ${
          amountLabel(tax.amount ?? 0, currency, 2)
        }`;
      })
      .join(" · ");
    if (taxes) text(taxes, 8, { color: MUTED });
    if (sandboxLine()) text(sandboxLine(), 9, { bold: true, color: rgb(0.55, 0.2, 0) });
  } else {
    text("No hotel selected yet. Search live hotels in the app.", 10, {
      color: MUTED,
    });
  }
  y -= 12;

  // Days
  for (const [index, day] of row.plan.days.entries()) {
    ensure(150);
    page.drawRectangle({
      x: PAGE.margin,
      y: y - 20,
      width: PAGE.width - PAGE.margin * 2,
      height: 20,
      color: BRAND,
    });
    page.drawText(
      clean(
        `${String(index + 1).padStart(2, "0")}  ·  ${new Date(
          `${day.date}T00:00:00Z`,
        ).toLocaleDateString("en-GB", {
          weekday: "short",
          day: "numeric",
          month: "short",
          timeZone: "UTC",
        })}`,
      ),
      {
        x: PAGE.margin + 8,
        y: y - 14,
        size: 10,
        font: bold,
        color: rgb(1, 1, 1),
      },
    );
    y -= 32;

    text(weatherText(day), 9, {
      bold: true,
      color: day.weather ? DEEP : rgb(0.55, 0.2, 0),
    });
    text(`Meals: ${day.meals.join("; ")}`, 9);
    text(`Moving around: ${day.travelTime}`, 9);
    text(
      `Estimated daily spend: ${amountLabel(
        day.cost,
        row.currency,
      )} per person, excluding hotel`,
      9,
    );
    text(`The day: ${day.sightseeing}`, 9);
    y -= 10;
  }

  // Footer on every page
  pages.forEach((p, i) => {
    p.drawLine({
      start: { x: PAGE.margin, y: PAGE.margin + 34 },
      end: { x: PAGE.width - PAGE.margin, y: PAGE.margin + 34 },
      thickness: 0.6,
      color: rgb(0.85, 0.84, 0.8),
    });
    p.drawText(
      "Daily costs are estimates, excluding the hotel. Hotel prices are live supplier prices; a booking needs payment and traveller details.",
      { x: PAGE.margin, y: PAGE.margin + 22, size: 7, font: regular, color: MUTED },
    );
    p.drawText(
      clean(
        `Booking happens only after payment. Weather by Open-Meteo (CC BY 4.0). Hotel photos: Nuitee.${
          sandboxLine() ? ` ${sandboxLine()}` : ""
        }`,
      ),
      { x: PAGE.margin, y: PAGE.margin + 13, size: 7, font: regular, color: MUTED },
    );
    const label = `Page ${i + 1} of ${pages.length}`;
    p.drawText(label, {
      x: PAGE.width - PAGE.margin - regular.widthOfTextAtSize(label, 7),
      y: PAGE.margin + 13,
      size: 7,
      font: regular,
      color: MUTED,
    });
  });

  return pdf.save();
}
