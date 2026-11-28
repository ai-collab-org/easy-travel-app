"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPlan } from "@/app/actions";
import { horizonEnd } from "@/lib/dates";

type Place = {
  name: string;
  country: string | null;
  admin1: string | null;
  lat: number;
  lon: number;
  timezone: string | null;
};

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function placeLabel(p: Place): string {
  return [p.name, p.admin1, p.country].filter(Boolean).join(", ");
}

export default function PlanForm() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<Place[]>([]);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [preference, setPreference] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const today = useMemo(localToday, []);
  const horizon = useMemo(() => horizonEnd(today), [today]);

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
        const res = await fetch(`/api/locations?q=${encodeURIComponent(q)}`, {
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
    setPending(true);
    try {
      const result = await createPlan({
        place: {
          name: place.name,
          country: place.country ?? undefined,
          lat: place.lat,
          lon: place.lon,
          timezone: place.timezone ?? undefined,
        },
        start,
        end,
        preference: preference.trim() || undefined,
      });
      if (!result.ok) {
        setError(result.message);
      } else {
        setNotice("Plan saved. It stays here when you refresh.");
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
        <h2 className="form-title">Plan a trip</h2>
        <p className="form-sub">
          A place, two dates, and anything you want the days to lean towards.
        </p>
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
                  <li key={`${option.lat}-${option.lon}-${i}`}>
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
                        {[option.admin1, option.country].filter(Boolean).join(", ")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <p className="hint">Choose from the list — the plan needs real coordinates.</p>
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

        <div className="field field-wide">
          <label htmlFor="preference">
            Preference <span className="optional">optional</span>
          </label>
          <textarea
            id="preference"
            className="input textarea"
            placeholder="Food, walking, museums, a slow pace…"
            maxLength={400}
            value={preference}
            onChange={(e) => setPreference(e.target.value)}
          />
        </div>
      </div>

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
          One destination · up to a month · live weather where it exists
        </p>
      </div>
    </form>
  );
}
