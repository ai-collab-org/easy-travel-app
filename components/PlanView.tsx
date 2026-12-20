"use client";

import { useEffect, useState } from "react";
import { apiFetchPlanRow, apiRequestApproval, apiSetDayHotel } from "@/lib/api";
import { WEATHER_MISSING, type Day, type RoutePoint } from "@/lib/plan";
import type { HotelOffer, HotelSnapshot } from "@/lib/hotel";
import { countryName, interestLabel } from "@/lib/options";
import { formatMoney } from "@/lib/money";
import type { PlanRow } from "@/lib/screen";
import { googleMapsDirectionsUrls } from "@/lib/maps";
import HotelSection from "@/components/HotelSection";
import DownloadButtons from "@/components/DownloadButtons";
import PlanChat from "@/components/PlanChat";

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

function prettyDate(iso: string, long = false): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", {
    weekday: long ? "long" : "short",
    day: "numeric",
    month: long ? "long" : "short",
    timeZone: "UTC",
  });
}

function weatherLine(day: Day): string {
  if (!day.weather) return WEATHER_MISSING;
  const label = WMO[day.weather.code] ?? "Weather";
  const rain =
    day.weather.precip === null ? "" : ` · ${day.weather.precip}% rain`;
  return `${label} · ${Math.round(day.weather.tmin)}–${Math.round(
    day.weather.tmax,
  )} °C${rain}`;
}

function routeDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return hours
    ? `${hours} hr${remainingMinutes ? ` ${remainingMinutes} min` : ""}`
    : `${minutes} min`;
}

function routeDistance(meters: number): string {
  return `${(meters / 1000).toFixed(1)} km`;
}

function GoogleMapsLinks({ points }: { points: RoutePoint[] }) {
  const urls = googleMapsDirectionsUrls(points);
  return (
    <>
      {urls.map((url, index) => (
        <a
          className="route-link"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          key={url}
        >
          {urls.length === 1
            ? "Open route in Google Maps"
            : `Google Maps leg ${index + 1} of ${urls.length}`}
        </a>
      ))}
      {urls.length > 1 ? (
        <p className="route-note">
          Open the Google Maps legs in order to follow the full route.
        </p>
      ) : null}
    </>
  );
}

function travellerText(row: PlanRow): string {
  const adults = `${row.adults} ${row.adults === 1 ? "adult" : "adults"}`;
  const children = row.children_ages.length
    ? ` · ${row.children_ages.length} ${
        row.children_ages.length === 1 ? "child" : "children"
      }`
    : "";
  return `${adults}${children} · ${row.rooms} ${
    row.rooms === 1 ? "room" : "rooms"
  }`;
}

type HotelChoice = {
  value: string;
  offerId: string;
  hotelId: string;
  name: string;
  place: string | null;
  selected: boolean;
};

export default function PlanView({
  row,
  onPlanRefined,
  onRowUpdated,
}: {
  row: PlanRow;
  onPlanRefined?: (row: PlanRow) => void;
  onRowUpdated?: (row: PlanRow) => void;
}) {
  const [daySaving, setDaySaving] = useState<string | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [approvalMessage, setApprovalMessage] = useState<string | null>(null);
  const firstNull = row.plan.days.findIndex((d) => d.weather === null);
  const selectedHotels = row.hotels ?? (row.hotel ? [row.hotel] : []);
  const hotelChoices: HotelChoice[] = [];
  const seenOfferIds = new Set<string>();
  const seenHotelIds = new Set<string>();
  const addChoice = (item: HotelOffer | HotelSnapshot, selected: boolean) => {
    const offerId = item.offerId || "";
    const hotelId = item.hotelId || "";
    if (offerId && seenOfferIds.has(offerId)) return;
    if (hotelId && seenHotelIds.has(hotelId)) return;
    if (offerId) seenOfferIds.add(offerId);
    if (hotelId) seenHotelIds.add(hotelId);
    hotelChoices.push({
      value: offerId || hotelId,
      offerId,
      hotelId,
      name: item.name,
      place: item.place ?? null,
      selected,
    });
  };
  for (const hotel of selectedHotels) addChoice(hotel, true);
  for (const offer of row.hotel_offers ?? []) addChoice(offer, false);
  const hotelForDay = (hotelId: string | null | undefined) =>
    hotelId
      ? hotelChoices.find(
          (choice) => choice.offerId === hotelId || choice.hotelId === hotelId,
        )
      : undefined;
  const placeGroups: { place: string; choices: HotelChoice[] }[] = [];
  const choicesByPlace = new Map<string, HotelChoice[]>();
  for (const choice of hotelChoices) {
    const place = choice.place?.trim() || row.place;
    const existing = choicesByPlace.get(place);
    if (existing) {
      existing.push(choice);
    } else {
      const created = [choice];
      choicesByPlace.set(place, created);
      placeGroups.push({ place, choices: created });
    }
  }
  const planStatus = row.status ?? "draft";
  const statusText =
    planStatus === "finalized"
      ? "finalized (PDF available)"
      : planStatus === "pending_approval"
        ? "pending_approval (awaiting the approver)"
        : "draft (request approval to enable the PDF)";

  useEffect(() => {
    if (planStatus !== "draft" && planStatus !== "pending_approval") return;
    const interval = setInterval(async () => {
      const result = await apiFetchPlanRow(row.id);
      if (!result.ok) return;
      const fresh = result.row as Partial<PlanRow>;
      if (fresh.status && fresh.status !== planStatus) {
        onRowUpdated?.({
          ...row,
          ...fresh,
          status: fresh.status,
          approval_token: fresh.approval_token ?? null,
          approval_requested_at: fresh.approval_requested_at ?? null,
          approval_decision: fresh.approval_decision ?? null,
          approval_decided_at: fresh.approval_decided_at ?? null,
          approval_log: fresh.approval_log ?? [],
        } as PlanRow);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [row.id, planStatus, onRowUpdated, row]);
  async function requestApproval() {
    setApprovalBusy(true);
    setApprovalMessage(null);
    try {
      const result = await apiRequestApproval(row.id);
      if (!result.ok) {
        setApprovalMessage(result.message);
        return;
      }
      setApprovalMessage(
        "Approval requested. The approver will get an email with links to approve or reject.",
      );
      onRowUpdated?.({
        ...row,
        status: "pending_approval",
        approval_token: row.approval_token ?? "pending",
        approval_requested_at:
          row.approval_requested_at ??
          new Date().toISOString(),
        approval_log: [...(row.approval_log ?? []), { requested_at: new Date().toISOString() }],
      } as PlanRow);
    } finally {
      setApprovalBusy(false);
    }
  }

  const destinationName = row.place.trim();
  placeGroups.sort((a, b) => {
    if (a.place === destinationName && b.place !== destinationName) return -1;
    if (b.place === destinationName && a.place !== destinationName) return 1;
    return 0;
  });

  async function changeDayHotel(date: string, hotelId: string) {
    setDaySaving(date);
    setDayError(null);
    const result = await apiSetDayHotel(row.id, date, hotelId || null);
    setDaySaving(null);
    if (!result.ok) {
      setDayError(result.message);
      return;
    }
    if (onRowUpdated) onRowUpdated(result.row);
    else onPlanRefined?.(result.row);
  }
  const boundary = firstNull > 0 ? row.plan.days[firstNull - 1].date : null;
  const interests = row.preferences?.interests ?? [];
  const pace = row.preferences?.pace;
  const lastUserMessage = [...(row.chat ?? [])]
    .reverse()
    .find((entry) => entry.role === "user")?.text;
  // Supplier IDs stay on the server; the client only needs public facts.
  const clientRow = row.hotel
    ? {
        ...row,
        hotel: { ...row.hotel, offerId: "", prebookId: null },
      }
    : row;

  return (
    <section className="plan" id="plan" data-plan-id={row.id}>
      {row.agent_status === "partial" ? (
        <p className="agent-partial-banner" role="status">
          Research stopped at the tool limit. This partial plan keeps what was
          gathered; run it again to complete the research.
        </p>
      ) : null}
      {lastUserMessage ? (
        <p className="plan-refined-banner" role="status">
          <strong>Updated from plan chat</strong> — “{lastUserMessage}”. This
          is a new plan version; the previous version stays in the plan list.
        </p>
      ) : null}
      <div className="plan-layout">
      <aside className="plan-rail">
      <div className="plan-head">
        <div>
          <p className="eyebrow">Generated plan</p>
          <h2 className="plan-title">
            {row.place}
            {row.country ? <span>, {row.country}</span> : null}
          </h2>
          <p className="plan-meta">
            {prettyDate(row.start_date, true)} → {prettyDate(row.end_date, true)}
          </p>
          <p className="plan-meta">
            {travellerText(row)} · {row.purpose === "work" ? "Work" : "Leisure"}
            {row.nationality ? ` · ${countryName(row.nationality)}` : ""}
          </p>
          <p className="plan-meta">
            {interests.length
              ? interests.map(interestLabel).join(" · ")
              : "No specific interests"}
            {pace ? ` · ${pace} pace` : ""}
          </p>
          <p className="plan-meta">
            <strong>Status:</strong> {statusText}
          </p>
          {row.budget_min !== null || row.budget_max !== null ? (
            <p className="plan-meta">
              Nightly budget:{" "}
              {row.budget_min !== null && row.budget_max !== null
                ? `${formatMoney(row.budget_min, row.currency)}–${formatMoney(
                    row.budget_max,
                    row.currency,
                  )}`
                : row.budget_min !== null
                  ? `from ${formatMoney(row.budget_min, row.currency)}`
                  : `up to ${formatMoney(row.budget_max ?? 0, row.currency)}`}
            </p>
          ) : null}
        </div>
        <DownloadButtons
          planId={row.id}
          plan={row.plan}
          placeName={row.place}
          planStatus={planStatus}
          actions={
            planStatus === "draft" || planStatus === "pending_approval" ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={approvalBusy}
                onClick={() => void requestApproval()}
              >
                {approvalBusy ? "Requesting…" : "Request approval"}
              </button>
            ) : null
          }
        />
        {approvalMessage ? (
          <p className="form-notice" role="status">
            {approvalMessage}
          </p>
        ) : null}
      </div>
      </aside>

      <div className="plan-main">
      <p className="plan-summary">{row.plan.summary}</p>

      <HotelSection
        key={row.id}
        row={clientRow}
        onPlanUpdated={onRowUpdated ?? onPlanRefined}
      />

      {dayError ? (
        <p className="form-error" role="alert">
          {dayError}
        </p>
      ) : null}

      <div className="days">
        {row.plan.days.map((day, i) => {
          const assigned = hotelForDay(day.hotelId);
          return (
          <article className="day" key={day.date}>
            <div className="day-rail">
              <span className="day-num">{String(i + 1).padStart(2, "0")}</span>
              <span className="day-date">{prettyDate(day.date)}</span>
            </div>

            <div className="day-body">
              <div className="day-stay">
                <p className="day-hotel">
                  {day.hotelId ? (
                    assigned ? (
                      <>
                        Stay at {assigned.name}
                        {!assigned.selected ? (
                          <span className="hotel-badge hotel-badge-muted">
                            Not selected yet
                          </span>
                        ) : null}
                      </>
                    ) : (
                      "Hotel not selected yet"
                    )
                  ) : (
                    "No hotel assigned"
                  )}
                </p>
                <label className="day-hotel-picker">
                  <span className="label">Hotel for this day</span>
                  <select
                    value={assigned?.value ?? ""}
                    onChange={(event) =>
                      void changeDayHotel(day.date, event.target.value)
                    }
                    disabled={daySaving === day.date}
                    aria-label={`Hotel for ${prettyDate(day.date)}`}
                  >
                    <option value="">No hotel assigned</option>
                    {placeGroups.map((group) => (
                      <optgroup key={group.place} label={group.place}>
                        {group.choices.map((choice) => (
                          <option key={choice.value} value={choice.value}>
                            {choice.name}
                            {choice.selected
                              ? " (selected)"
                              : " (not selected yet)"}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
              </div>
              {boundary && i === firstNull ? (
                <p className="weather-boundary">
                  Live weather stops after {prettyDate(boundary, true)}. The rest
                  of this trip is beyond the forecast window.
                </p>
              ) : null}

              <p className={day.weather ? "weather" : "weather weather-missing"}>
                {weatherLine(day)}
              </p>

              <div className="day-grid">
                <div>
                  <h3 className="label">Meals</h3>
                  <ul className="meals">
                    {day.meals.map((meal, mealIndex) => (
                      <li key={`${meal}-${mealIndex}`}>{meal}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="label">Moving around</h3>
                  {day.routeStatus === "ready" &&
                  day.routeDurationSeconds != null &&
                  day.routeDistanceMeters != null ? (
                    <>
                      <p className="body-text">
                        Approx. drive: {routeDuration(day.routeDurationSeconds)} ·{" "}
                        {routeDistance(day.routeDistanceMeters)}
                      </p>
                      <p className="route-points">
                        {(day.routePoints ?? [])
                          .map((point) => point.name)
                          .join(" → ")}
                      </p>
                      {day.routeUrl ? (
                        <a
                          className="route-link"
                          href={day.routeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open route in OpenStreetMap
                        </a>
                      ) : null}
                      <GoogleMapsLinks points={day.routePoints ?? []} />
                      <p className="route-note">
                        The estimate above uses OSRM road data; Google Maps may
                        recalculate directions and timing. Flights and live traffic
                        are excluded. Map data © OpenStreetMap contributors.
                      </p>
                    </>
                  ) : (
                    <p className="body-text">
                      {day.routeMessage ??
                        (row.hotel
                          ? "A route estimate is not available for this day."
                          : "Select a hotel to calculate routes for the itinerary.")}
                    </p>
                  )}
                  {(day.unmatchedStops?.length ?? 0) > 0 ? (
                    <p className="route-note">
                      Not shown on the map: {day.unmatchedStops?.join(", ")}.
                    </p>
                  ) : null}
                </div>

                <div>
                  <h3 className="label">Est. daily spend</h3>
                  <p className="cost">
                    {formatMoney(day.cost, row.currency)}
                    <span className="cost-unit">
                      per person / day · {row.currency}
                      <br />
                      excl. hotel
                    </span>
                  </p>
                </div>
              </div>

              <div className="sight">
                <h3 className="label">The day</h3>
                <p className="body-text">{day.sightseeing}</p>
              </div>
            </div>
          </article>
          );
        })}
      </div>

      {row.agent_trace?.length ? (
        <details className="agent-trace">
          <summary>How this plan was made</summary>
          <ul>
            {row.agent_trace.map((step, i) => (
              <li key={`${step.tool}-${i}`}>
                <span>{step.tool}</span>
                <span>
                  {step.status} · {step.summary}
                  {typeof step.durationMs === "number"
                    ? ` · ${step.durationMs} ms`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <PlanChat
        key={`chat-${row.id}`}
        row={row}
        onRefined={onPlanRefined}
      />

      <div className="plan-labels">
        <p>
          <strong>Suggestion, not a fact.</strong> Meals and sightseeing are
          generated suggestions. Hotel names, photos, ratings and prices come
          from Nuitee.
        </p>
        <p>
          <strong>Estimate, not a quote.</strong> Each daily figure is for one
          person, meals and local transport only, excluding the hotel. The hotel
          price is a live supplier price; a booking is created only after payment
          and your traveller details are complete.
        </p>
        <p>
          <strong>Booking happens only after you pay.</strong> Weather is live
          only inside the forecast window; later days are marked unavailable.
          Verify a hotel price before relying on it.
        </p>
      </div>
      </div>
      </div>
    </section>
  );
}
