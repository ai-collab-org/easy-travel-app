import { WEATHER_MISSING, type Day } from "@/lib/plan";
import { countryName, interestLabel } from "@/lib/options";
import { formatMoney } from "@/lib/money";
import type { PlanRow } from "@/lib/screen";
import HotelSection from "@/components/HotelSection";
import DownloadButtons from "@/components/DownloadButtons";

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

export default function PlanView({ row }: { row: PlanRow }) {
  const firstNull = row.plan.days.findIndex((d) => d.weather === null);
  const boundary = firstNull > 0 ? row.plan.days[firstNull - 1].date : null;
  const interests = row.preferences?.interests ?? [];
  const pace = row.preferences?.pace;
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
        <DownloadButtons planId={row.id} />
      </div>
      </aside>

      <div className="plan-main">
      <p className="plan-summary">{row.plan.summary}</p>

      <HotelSection key={row.id} row={clientRow} />

      <div className="days">
        {row.plan.days.map((day, i) => (
          <article className="day" key={day.date}>
            <div className="day-rail">
              <span className="day-num">{String(i + 1).padStart(2, "0")}</span>
              <span className="day-date">{prettyDate(day.date)}</span>
            </div>

            <div className="day-body">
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
                    {day.meals.map((meal) => (
                      <li key={meal}>{meal}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="label">Moving around</h3>
                  <p className="body-text">
                    {day.travelTime}
                    {day.actualTravelTime ? (
                      <span>
                        {" "}
                        <strong className="text-accent">
                          ({Math.round(day.actualTravelTime)} mins real)
                        </strong>
                      </span>
                    ) : null}
                  </p>
                  {day.commuteType ? (
                    <p className="body-text" style={{ fontSize: "0.85rem", opacity: 0.8 }}>
                      Mode: {day.commuteType === "car" ? "🚗 Car" : "✈️ Flight + Rent"}
                    </p>
                  ) : null}
                  {day.routeUrl ? (
                    <a
                      className="route-link"
                      href={day.routeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open the best route in Google Maps
                    </a>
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
        ))}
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
