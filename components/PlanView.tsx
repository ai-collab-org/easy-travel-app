import { WEATHER_MISSING, type Day } from "@/lib/plan";
import type { PlanRow } from "@/lib/screen";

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

export default function PlanView({ row }: { row: PlanRow }) {
  const firstNull = row.plan.days.findIndex((d) => d.weather === null);
  const boundary =
    firstNull > 0 ? row.plan.days[firstNull - 1].date : null;

  return (
    <section className="plan" id="plan">
      <div className="plan-head">
        <div>
          <p className="eyebrow">
            {row.source === "model" ? "Generated plan" : "Sample plan"}
          </p>
          <h2 className="plan-title">
            {row.place}
            {row.country ? <span>, {row.country}</span> : null}
          </h2>
          <p className="plan-meta">
            {prettyDate(row.start_date, true)} → {prettyDate(row.end_date, true)}
            {row.preference ? ` · ${row.preference}` : ""}
          </p>
        </div>
        <a className="btn btn-primary" href={`/api/export/${row.id}`}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 3v11m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Download Excel
        </a>
      </div>

      {row.source === "demo" ? (
        <p className="source-note">
          Built-in sample — no model key is configured, so this plan came from a
          template, not an AI generation.
        </p>
      ) : null}

      <p className="plan-summary">{row.plan.summary}</p>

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

              <p
                className={
                  day.weather ? "weather" : "weather weather-missing"
                }
              >
                {weatherLine(day)}
              </p>

              <div className="day-grid">
                <div>
                  <h3 className="label">Stay</h3>
                  <p className="hotel-name">{day.hotel.name}</p>
                  <p className="hotel-meta">
                    {day.hotel.area} ·{" "}
                    <span className={`band band-${day.hotel.band}`}>
                      {day.hotel.band}
                    </span>
                  </p>
                </div>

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
                  <p className="body-text">{day.travelTime}</p>
                </div>

                <div>
                  <h3 className="label">Est. cost</h3>
                  <p className="cost">
                    ${Math.round(day.costUSD)}
                    <span className="cost-unit">
                      per person / day
                      <br />
                      incl. accommodation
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

      <div className="plan-labels">
        <p>
          <strong>Suggestion, not a fact.</strong> Hotel names, areas and
          sightseeing are generated. There is no availability check and no
          numeric hotel price.
        </p>
        <p>
          <strong>Estimate, not a quote.</strong> Each daily figure is for one
          person, accommodation included. Nothing here is a rate or a booking
          price.
        </p>
        <p>
          <strong>Nothing is booked.</strong> Weather is live only inside the
          forecast window; later days are marked unavailable.
        </p>
      </div>
    </section>
  );
}
