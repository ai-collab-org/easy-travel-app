"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiCreatePlan } from "@/lib/api";
import { horizonEnd } from "@/lib/dates";
import { splitOccupancies } from "@/lib/input";
import { CURRENCIES } from "@/lib/money";
import {
  COUNTRIES,
  INTERESTS,
  PACES,
  PURPOSES,
  countryName,
  type Interest,
  type Pace,
  type Purpose,
} from "@/lib/options";

type Place = {
  placeId: string;
  name: string;
  address: string;
  country: string | null;
  admin1: string | null;
  lat: number | null;
  lon: number | null;
  timezone: string | null;
  source: "nuitee" | "geocode";
};

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function placeLabel(p: Place): string {
  return [p.name, p.address].filter(Boolean).join(", ");
}

export default function PlanForm() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [adults, setAdults] = useState(2);
  const [childAges, setChildAges] = useState<number[]>([]);
  const [rooms, setRooms] = useState(1);
  const [purpose, setPurpose] = useState<Purpose>("leisure");
  const [interests, setInterests] = useState<Interest[]>([]);
  const [pace, setPace] = useState<Pace>("relaxed");
  const [nationality, setNationality] = useState("IN");
  const [currency, setCurrency] = useState("USD");
  const [budgetMin, setBudgetMin] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const today = useMemo(localToday, []);
  const horizon = useMemo(() => horizonEnd(today), [today]);
  const maxRooms = Math.max(1, Math.min(5, adults));
  const split = useMemo(
    () => splitOccupancies(adults, childAges, rooms),
    [adults, childAges, rooms],
  );

  useEffect(() => {
    const q = query.trim();
    if (place || q.length < 2) {
      setOptions([]);
      return;
    }
    const timer = setTimeout(async () => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      try {
        const res = await fetch(`/api/backend/places?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        const json = (await res.json()) as { results?: Place[] };
        setOptions(json.results ?? []);
        setOpen(true);
      } catch {
        /* aborted or offline */
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query, place]);

  useEffect(() => {
    if (rooms > maxRooms) setRooms(maxRooms);
  }, [maxRooms, rooms]);

  function setChildCount(count: number) {
    setChildAges((prev) => {
      const next = prev.slice(0, count);
      while (next.length < count) next.push(8);
      return next;
    });
    setError(null);
  }

  function toggleInterest(value: Interest) {
    setInterests((prev) =>
      prev.includes(value)
        ? prev.filter((item) => item !== value)
        : [...prev, value],
    );
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!place) {
      setError("Pick a place from the list.");
      return;
    }
    if (!start || !end) {
      setError("Choose both dates.");
      return;
    }
    if (!split.ok) {
      setError(split.message);
      return;
    }
    const min = budgetMin.trim() === "" ? null : Number(budgetMin);
    const max = budgetMax.trim() === "" ? null : Number(budgetMax);
    if (min !== null && (!Number.isFinite(min) || min < 0)) {
      setError("The minimum nightly budget must be 0 or more.");
      return;
    }
    if (max !== null && (!Number.isFinite(max) || max <= 0)) {
      setError("The maximum nightly budget must be more than 0.");
      return;
    }
    if (min !== null && max !== null && min > max) {
      setError("The minimum nightly budget cannot exceed the maximum.");
      return;
    }
    setPending(true);
    try {
      const result = await apiCreatePlan({
        place: {
          placeId: place.placeId,
          name: place.name,
          address: place.address || undefined,
          country: place.country ?? undefined,
          lat: place.lat ?? undefined,
          lon: place.lon ?? undefined,
          timezone: place.timezone ?? undefined,
        },
        start,
        end,
        adults,
        childrenAges: childAges,
        rooms,
        purpose,
        interests,
        pace,
        nationality,
        currency,
        budgetMin: min,
        budgetMax: max,
      });
      if (!result.ok) {
        setError(result.message);
      } else {
        setNotice("Plan saved. Find a hotel below and verify its live price.");
        router.refresh();
        document
          .getElementById("plan")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch {
      setError("Application is not able to cater your request");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form-card" onSubmit={onSubmit} noValidate>
      <div className="form-head">
        <div>
          <p className="eyebrow">Build a trip</p>
          <h2 className="form-title">Plan a trip</h2>
          <p className="form-sub">
            A place, your dates and your travellers. Live hotel prices follow
            the currency and nightly budget you choose.
          </p>
        </div>
      </div>

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-index">01</span>
          <div>
            <h3 className="form-section-title">Destination & dates</h3>
            <p className="form-section-sub">
              Pick a place from the list, then the days you are away.
            </p>
          </div>
        </div>
        <div className="form-grid">
          <div className="field field-wide">
            <label htmlFor="place">Place</label>
            <div className="combo">
              <input
                id="place"
                className="input"
                autoComplete="off"
                placeholder="Start typing a city…"
                value={query}
                aria-autocomplete="list"
                aria-expanded={open}
                aria-controls="place-list"
                role="combobox"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPlace(null);
                  setError(null);
                }}
                onFocus={() => options.length > 0 && setOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setOpen(false);
                }}
              />
              {open && options.length > 0 ? (
                <ul className="combo-list" id="place-list" role="listbox">
                  {options.map((option, i) => (
                    <li key={`${option.placeId}-${option.lat}-${i}`}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={false}
                        className="combo-option"
                        onClick={() => {
                          setPlace(option);
                          setQuery(placeLabel(option));
                          setOpen(false);
                          setOptions([]);
                        }}
                      >
                        <span className="combo-name">{option.name}</span>
                        <span className="combo-meta">
                          {option.address || "Live hotel search unavailable"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <p className="hint">
              Choose from the list — hotels and weather use this destination.
            </p>
          </div>

          <div className="field">
            <label htmlFor="start">Start date</label>
            <input
              id="start"
              className="input"
              type="date"
              min={today}
              max={horizon}
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setError(null);
              }}
            />
          </div>

          <div className="field">
            <label htmlFor="end">End date</label>
            <input
              id="end"
              className="input"
              type="date"
              min={start || today}
              max={horizon}
              value={end}
              onChange={(e) => {
                setEnd(e.target.value);
                setError(null);
              }}
            />
          </div>
        </div>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-index">02</span>
          <div>
            <h3 className="form-section-title">Travellers & rooms</h3>
            <p className="form-section-sub">
              We split the party across rooms using the summary below.
            </p>
          </div>
        </div>

        <div className="form-grid form-grid-3">
          <div className="field">
            <label htmlFor="adults">Adults</label>
            <select
              id="adults"
              className="input"
              value={adults}
              onChange={(e) => setAdults(Number(e.target.value))}
            >
              {Array.from({ length: 9 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="children">Children</label>
            <select
              id="children"
              className="input"
              value={childAges.length}
              onChange={(e) => setChildCount(Number(e.target.value))}
            >
              {Array.from({ length: 9 }, (_, i) => i).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="rooms">Rooms</label>
            <select
              id="rooms"
              className="input"
              value={rooms}
              onChange={(e) => setRooms(Number(e.target.value))}
            >
              {Array.from({ length: maxRooms }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        {childAges.length > 0 ? (
          <div className="field field-wide child-ages">
            <span className="label-text">Ages of children</span>
            <div className="age-grid">
              {childAges.map((age, i) => (
                <label className="age-field" key={`child-${i}`}>
                  <span>Child {i + 1}</span>
                  <select
                    className="input"
                    aria-label={`Age of child ${i + 1}`}
                    value={age}
                    onChange={(e) => {
                      const next = [...childAges];
                      next[i] = Number(e.target.value);
                      setChildAges(next);
                    }}
                  >
                    {Array.from({ length: 18 }, (_, n) => n).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        ) : null}

        <div className="summary-row">
          <div className="field">
            <label htmlFor="nationality">Guest nationality</label>
            <select
              id="nationality"
              className="input"
              value={nationality}
              onChange={(e) => setNationality(e.target.value)}
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <span className="label-text">Rooms summary</span>
            <p className={split.ok ? "occupancy" : "occupancy occupancy-bad"}>
              {split.ok ? split.summary.join(" · ") : split.message}
            </p>
          </div>
        </div>
      </section>

      <section className="form-section form-section-budget">
        <div className="form-section-head">
          <span className="form-section-index">03</span>
          <div>
            <h3 className="form-section-title">Hotel budget</h3>
            <p className="form-section-sub">
              Live Nuitee prices for all rooms, per night. Leave the range blank
              for any price.
            </p>
          </div>
        </div>

        <div className="budget-layout">
          <div className="field">
            <label htmlFor="currency">Prices in</label>
            <select
              id="currency"
              className="input"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="budget-range">
            <div className="field">
              <label htmlFor="budgetMin">Min per night ({currency})</label>
              <input
                id="budgetMin"
                className="input"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                placeholder="Any"
                value={budgetMin}
                onChange={(e) => {
                  setBudgetMin(e.target.value);
                  setError(null);
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="budgetMax">Max per night ({currency})</label>
              <input
                id="budgetMax"
                className="input"
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                placeholder="Any"
                value={budgetMax}
                onChange={(e) => {
                  setBudgetMax(e.target.value);
                  setError(null);
                }}
              />
            </div>
          </div>
        </div>
        <p className="hint budget-hint">
          Optional. Prices are live from Nuitee; nothing is booked.
        </p>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <span className="form-section-index">04</span>
          <div>
            <h3 className="form-section-title">Trip style</h3>
            <p className="form-section-sub">
              Used for the itinerary and the hotel recommendation.
            </p>
          </div>
        </div>

        <div className="style-block">
          <span className="label-text">Purpose of travel</span>
          <div className="segmented" role="radiogroup" aria-label="Purpose of travel">
            {PURPOSES.map((p) => (
              <label
                key={p.value}
                className={`segment${purpose === p.value ? " segment-on" : ""}`}
              >
                <input
                  type="radio"
                  name="purpose"
                  value={p.value}
                  checked={purpose === p.value}
                  onChange={() => setPurpose(p.value)}
                />
                {p.label}
              </label>
            ))}
          </div>
        </div>

        <div className="style-block">
          <span className="label-text">Interests</span>
          <div className="checks">
            {INTERESTS.map((interest) => (
              <label key={interest.value} className="check">
                <input
                  type="checkbox"
                  checked={interests.includes(interest.value)}
                  onChange={() => toggleInterest(interest.value)}
                />
                {interest.label}
              </label>
            ))}
          </div>
        </div>

        <div className="style-block">
          <span className="label-text">Pace</span>
          <div className="segmented" role="radiogroup" aria-label="Pace">
            {PACES.map((p) => (
              <label
                key={p.value}
                className={`segment${pace === p.value ? " segment-on" : ""}`}
              >
                <input
                  type="radio"
                  name="pace"
                  value={p.value}
                  checked={pace === p.value}
                  onChange={() => setPace(p.value)}
                />
                {p.label}
              </label>
            ))}
          </div>
        </div>
      </section>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? <p className="form-notice">{notice}</p> : null}

      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Planning your days…" : "Build the itinerary"}
        </button>
        <p className="form-foot">
          One destination · live hotels · {countryName(nationality)} · prices in{" "}
          {currency} · up to a month
        </p>
      </div>
    </form>
  );
}
