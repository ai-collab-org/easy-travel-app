import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import test from "node:test";
import { buildPdf, buildWorkbook, exportFilename } from "../lib/export.ts";
import type { PlanRow } from "../lib/screen.ts";

const row: PlanRow = {
  id: "00000000-0000-0000-0000-000000000001",
  created_at: "2026-12-01T10:00:00Z",
  place: "Lisbon",
  country: "Portugal",
  place_id: "ChIJ_x",
  lat: 38.7,
  lon: -9.1,
  timezone: "Europe/Lisbon",
  start_date: "2027-01-10",
  end_date: "2027-01-12",
  preference: "Leisure trip",
  source: "model",
  plan: {
    summary: "Three days in Lisbon.",
    days: [
      {
        date: "2027-01-10",
        weather: { tmax: 16, tmin: 9, code: 2, precip: 10 },
        meals: ["a bakery breakfast", "market lunch"],
        travelTime: "20 min between stops",
        cost: 55,
        sightseeing: "A walk through the old streets.",
      },
      {
        date: "2027-01-11",
        weather: null,
        meals: ["breakfast at the guesthouse"],
        travelTime: "25 min between stops",
        cost: 45,
        sightseeing: "A slow day. Weather information is not available for these dates.",
      },
      {
        date: "2027-01-12",
        weather: null,
        meals: ["a late brunch"],
        travelTime: "15 min between stops",
        cost: 40,
        sightseeing: "A last walk. Weather information is not available for these dates.",
      },
    ],
  },
  adults: 2,
  children_ages: [8],
  rooms: 1,
  purpose: "leisure",
  preferences: { interests: ["food"], pace: "relaxed" },
  nationality: "IN",
  currency: "USD",
  budget_min: null,
  budget_max: null,
  hotel_offers: null,
  recommended_hotel_id: null,
  agent_status: "complete",
  agent_trace: [],
  hotel: null,
};

test("the Excel file is a valid xlsx container with a v2 filename", async () => {
  const bytes = await buildWorkbook(row);
  assert.ok(bytes.byteLength > 1000);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(exportFilename(row, "xlsx"), "easy-travel-lisbon-2027-01-10.xlsx");
});

test("the PDF is generated with no hotel and starts with %PDF", async () => {
  const bytes = await buildPdf(row);
  assert.ok(bytes.byteLength > 1000);
  const head = Buffer.from(bytes.slice(0, 5)).toString("ascii");
  assert.equal(head, "%PDF-");
  assert.equal(exportFilename(row, "pdf"), "easy-travel-lisbon-2027-01-10.pdf");
});

test("a verified hotel row still builds both files", async () => {
  const withHotel: PlanRow = {
    ...row,
    hotel: {
      offerId: "opaque-offer",
      hotelId: "h1",
      name: "Hotel One",
      address: "1 Main Street",
      stars: 4,
      rating: 8.5,
      photoUrl: null,
      roomName: "Double Room",
      roomId: "r1",
      mappedRoomIds: ["r1"],
      total: 300,
      perNight: 100,
      nights: 3,
      currency: "USD",
      taxes: [],
      searchedAt: "2026-12-01T10:00:00Z",
      searchTotal: 300,
      prebookId: "opaque-prebook",
      prebookTotal: 300,
      priceDifferencePercent: 0,
      verifiedAt: "2026-12-01T10:01:00Z",
      guestSummary: "Room 1: 2 adults + 1 child (8)",
    },
  };
  const pdf = await buildPdf(withHotel);
  const xlsx = await buildWorkbook(withHotel);
  assert.equal(Buffer.from(pdf.slice(0, 5)).toString("ascii"), "%PDF-");
  assert.ok(xlsx.byteLength > 1000);
});


test("the Excel daily column follows the plan currency", async () => {
  const inr: PlanRow = { ...row, currency: "INR" };
  const bytes = await buildWorkbook(inr);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes.buffer as ArrayBuffer);
  const sheet = wb.getWorksheet("Itinerary");
  assert.ok(sheet);
  assert.match(String(sheet.getRow(12).getCell(5).value), /INR/);
  assert.equal(sheet.getRow(13).getCell(5).value, 55);
  const notes = wb.getWorksheet("Notes");
  const all: string[] = [];
  notes?.eachRow((r) => all.push(String(r.getCell(1).value ?? "")));
  assert.ok(all.some((line) => line.includes("in INR")));
});
