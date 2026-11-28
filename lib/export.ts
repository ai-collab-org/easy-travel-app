import ExcelJS from "exceljs";
import { WEATHER_MISSING } from "./plan.ts";
import type { PlanRow } from "./screen.ts";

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

export function exportFilename(row: PlanRow): string {
  return `easy-travel-${slug(row.place)}-${row.start_date}.xlsx`;
}

export async function buildWorkbook(row: PlanRow): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Easy Travel AI Agent App";
  wb.created = new Date();

  const sheet = wb.addWorksheet("Itinerary", {
    views: [{ state: "frozen", ySplit: 6 }],
  });
  sheet.columns = [
    { width: 6 },
    { width: 12 },
    { width: 26 },
    { width: 24 },
    { width: 18 },
    { width: 10 },
    { width: 34 },
    { width: 30 },
    { width: 14 },
    { width: 52 },
  ];

  sheet.mergeCells("A1:J1");
  const title = sheet.getCell("A1");
  title.value = `Easy Travel — ${row.place}${
    row.country ? `, ${row.country}` : ""
  }`;
  title.font = { size: 18, bold: true, color: { argb: "FF0B1220" } };

  sheet.mergeCells("A2:J2");
  sheet.getCell("A2").value = `${row.start_date} to ${row.end_date}${
    row.preference ? ` · preference: ${row.preference}` : ""
  }`;
  sheet.getCell("A2").font = { size: 11, color: { argb: "FF5A6371" } };

  sheet.mergeCells("A3:J3");
  sheet.getCell("A3").value =
    "Costs are estimates per person per day, accommodation included — not quotes. Hotels are suggestions. Nothing is booked.";
  sheet.getCell("A3").font = { size: 10, italic: true, color: { argb: "FF5A6371" } };

  const headRow = sheet.getRow(6);
  const heads = [
    "Day",
    "Date",
    "Hotel",
    "Area",
    "Band",
    "Meals",
    "Travel time",
    "Est. cost, USD per person",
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
  headRow.height = 30;

  row.plan.days.forEach((day, i) => {
    const r = sheet.addRow([
      i + 1,
      day.date,
      day.hotel.name,
      day.hotel.area,
      day.hotel.band,
      day.meals.join("; "),
      day.travelTime,
      day.costUSD,
      weatherText(day),
      day.sightseeing,
    ]);
    r.alignment = { vertical: "top", wrapText: true };
    r.getCell(8).numFmt = '"$"#,##0';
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
  notes.columns = [{ width: 110 }];
  const lines = [
    "Notes",
    "",
    `Summary: ${row.plan.summary}`,
    "",
    "Every cost is an estimate for one person for that day, accommodation included. It is not a quote, a rate, or a booking price.",
    "Hotel names and areas are suggestions. There is no availability check and no numeric hotel price.",
    "Sightseeing is generated suggestion, not verified information. Opening hours may be wrong or out of date.",
    "Weather is live only for the forecast window. Days outside it say: " + WEATHER_MISSING + ".",
    "Nothing is booked, reserved, or paid for.",
    "",
    "Weather data by Open-Meteo (CC BY 4.0).",
    `Generated ${new Date(row.created_at).toISOString().slice(0, 10)}. Source: ${row.source === "model" ? "AI generation" : "built-in sample"}.`,
  ];
  lines.forEach((line, i) => {
    const cell = notes.getCell(`A${i + 1}`);
    cell.value = line;
    cell.alignment = { wrapText: true };
    if (i === 0) cell.font = { bold: true, size: 14 };
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}
