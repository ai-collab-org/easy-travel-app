"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  apiSearchPlaces,
  apiSearchRouteLocations,
  streamAgentRun,
  type AgentEvent,
  type PlaceSuggestion,
} from "@/lib/api";
import type { PlanRow } from "@/lib/screen";
import { horizonEnd } from "@/lib/dates";
import { splitOccupancies, type RouteLocation } from "@/lib/input";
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

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function locationLabel(name: string, address: string): string {
  const cleanName = name.trim();
  const cleanAddress = address.trim();
  const normalizedName = cleanName.toLowerCase();
  const normalizedAddress = cleanAddress.toLowerCase();
  if (
    cleanName &&
    (normalizedAddress === normalizedName ||
      normalizedAddress.startsWith(`${normalizedName},`))
  ) {
    return cleanAddress;
  }
  return [cleanName, cleanAddress].filter(Boolean).join(", ");
}

function placeLabel(place: PlaceSuggestion): string {
  return locationLabel(place.name, place.address);
}

const TOOL_LABELS: Record<string, string> = {
  resolve_place: "Resolving the destination",
  get_weather: "Checking live weather",
  search_hotels: "Searching live hotels",
};

function growAgentStep(
  steps: { tool: string; status: "running" | "ok" | "error"; summary?: string }[],
  event: AgentEvent,
) {
  if (event.type === "run_started") {
    return [{ tool: "research", status: "running" as const }];
  }
  if (event.type === "tool_started") {
    return [...steps, { tool: event.tool, status: "running" as const }];
  }
  if (event.type === "tool_result") {
    const next = [...steps];
    for (let i = next.length - 1; i >= 0; i -= 1) {
      if (next[i].tool === event.tool && next[i].status === "running") {
        next[i] = { ...next[i], status: event.status, summary: event.summary };
        return next;
      }
    }
    return next;
  }
  if (event.type === "plan_ready" || event.type === "partial_plan") {
    return steps.map((step) =>
      step.status === "running" ? { ...step, status: "ok" as const } : step,
    );
  }
  if (event.type === "error") {
    return steps.map((step) =>
      step.status === "running" ? { ...step, status: "error" as const } : step,
    );
  }
  return steps;
}

export default function PlanForm({
  onPlanReady,
}: {
  onPlanReady?: (row: PlanRow) => void;
}) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<PlaceSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<PlaceSuggestion | null>(null);
  const [placeLoading, setPlaceLoading] = useState(false);
  const [placeSearchError, setPlaceSearchError] = useState<string | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [startLocationQuery, setStartLocationQuery] = useState("");
  const [startLocation, setStartLocation] = useState<RouteLocation | null>(null);
  const [startLocationOptions, setStartLocationOptions] = useState<RouteLocation[]>([]);
  const [startLocationOpen, setStartLocationOpen] = useState(false);
  const [startLocationLoading, setStartLocationLoading] = useState(false);
  const [startLocationError, setStartLocationError] = useState<string | null>(null);
  const [commuteMode, setCommuteMode] = useState<"car" | "fly_then_rent">("car");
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
  const [agentSteps, setAgentSteps] = useState<
    { tool: string; status: "running" | "ok" | "error"; summary?: string }[]
  >([]);
  const abort = useRef<AbortController | null>(null);
  const locationAbort = useRef<AbortController | null>(null);
  const runAbort = useRef<AbortController | null>(null);

  const today = useMemo(localToday, []);
  const horizon = useMemo(() => horizonEnd(today), [today]);
  const maxRooms = Math.max(1, Math.min(5, adults));
  const split = useMemo(
    () => splitOccupancies(adults, childAges, rooms),
    [adults, childAges, rooms],
  );

  useEffect(() => {
    const q = query.trim();
    if (place || q.length < 3) {
      setOptions([]);
      setOpen(false);
      setPlaceLoading(false);
      return;
    }
    let controller: AbortController | null = null;
    const timer = setTimeout(() => {
      abort.current?.abort();
      controller = new AbortController();
      abort.current = controller;
      setPlaceLoading(true);
      setPlaceSearchError(null);
      void apiSearchPlaces(q, controller.signal)
        .then((result) => {
          if (controller?.signal.aborted) return;
          if (!result.ok) {
            setOptions([]);
            setOpen(false);
            setPlaceSearchError(result.message);
            return;
          }
          setOptions(result.results);
          setOpen(true);
        })
        .catch((error: unknown) => {
          if (controller?.signal.aborted) return;
          setPlaceSearchError(
            error instanceof Error
              ? error.message
              : "Destination search is unavailable.",
          );
        })
        .finally(() => {
          if (!controller?.signal.aborted) setPlaceLoading(false);
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller?.abort();
    };
  }, [query, place]);

  useEffect(() => {
    const q = startLocationQuery.trim();
    if (startLocation || q.length < 3) {
      setStartLocationOptions([]);
      setStartLocationOpen(false);
      setStartLocationLoading(false);
      return;
    }
    let controller: AbortController | null = null;
    const timer = setTimeout(() => {
      locationAbort.current?.abort();
      controller = new AbortController();
      locationAbort.current = controller;
      setStartLocationLoading(true);
      setStartLocationError(null);
      void apiSearchRouteLocations(
        q,
        {
          airportOnly: commuteMode === "fly_then_rent",
          destination: place
            ? [place.name, place.country].filter(Boolean).join(", ")
            : "",
          near:
            place?.lat != null && place.lon != null
              ? { lat: place.lat, lon: place.lon }
              : null,
        },
        controller.signal,
      )
        .then((result) => {
          if (controller?.signal.aborted) return;
          if (!result.ok) {
            setStartLocationOptions([]);
            setStartLocationError(result.message);
            return;
          }
          setStartLocationOptions(result.results);
          setStartLocationOpen(true);
        })
        .catch((error: unknown) => {
          if (controller?.signal.aborted) return;
          setStartLocationError(
            error instanceof Error
              ? error.message
              : "Starting-location search is unavailable.",
          );
        })
        .finally(() => {
          if (!controller?.signal.aborted) setStartLocationLoading(false);
        });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller?.abort();
    };
  }, [startLocationQuery, startLocation, commuteMode, place]);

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
    if (!startLocation) {
      setError("Pick a starting location from the suggestions.");
      return;
    }
    if (commuteMode === "fly_then_rent" && !startLocation.isAirport) {
      setError("Pick an arrival airport for fly-then-rent.");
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
    setAgentSteps([]);
    const controller = new AbortController();
    runAbort.current = controller;

    const refreshToPlan = (event: AgentEvent) => {
      const row =
        "plan" in event && event.plan && typeof event.plan === "object"
          ? (event.plan as PlanRow)
          : null;
      if (row?.id) onPlanReady?.(row);
    };

    try {
      await streamAgentRun(
        {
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
          startLocation,
          commuteMode,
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
        },
        (event) => {
          setAgentSteps((steps) => growAgentStep(steps, event));
          if (event.type === "plan_ready") {
            setNotice("Plan ready. The research trace is on the plan.");
            refreshToPlan(event);
          }
          if (event.type === "partial_plan") {
            setNotice(
              event.message ??
                "Research stopped at the tool limit. The partial plan is saved.",
            );
            refreshToPlan(event);
          }
          if (event.type === "error") {
            setError(event.message);
          }
        },
        controller.signal,
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setNotice("Research cancelled. You can try again.");
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Application is not able to cater your request",
        );
      }
    } finally {
      runAbort.current = null;
      setPending(false);
    }
  }

  function cancelRun() {
    runAbort.current?.abort();
    setPending(false);
    setNotice("Research cancelled. You can try again.");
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
                  setPlaceSearchError(null);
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
                          setPlaceSearchError(null);
                          locationAbort.current?.abort();
                          setStartLocation(null);
                          setStartLocationQuery("");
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
            <p className="hint" aria-live="polite">
              {placeLoading
                ? "Searching cities…"
                : placeSearchError ??
                  (open && options.length === 0
                    ? "No cities matched. Try another spelling."
                    : "Choose a city from the list; hotels and weather use this destination.")}
            </p>
            <p className="hint">
              Suggestions by{" "}
              <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">
                Geoapify
              </a>{" "}
              · ©{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
              >
                OpenStreetMap contributors
              </a>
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

          <div className="field field-wide">
            <label htmlFor="startLocation">
              {commuteMode === "fly_then_rent"
                ? "Arrival airport"
                : "Starting location"}
            </label>
            <div className="combo">
              <input
                id="startLocation"
                className="input"
                type="text"
                autoComplete="off"
                placeholder={
                  commuteMode === "fly_then_rent"
                    ? "Search for an arrival airport…"
                    : "Search for a city, airport or address…"
                }
                value={startLocationQuery}
                aria-autocomplete="list"
                aria-expanded={startLocationOpen}
                aria-controls="route-location-list"
                role="combobox"
                onChange={(event) => {
                  locationAbort.current?.abort();
                  setStartLocationQuery(event.target.value);
                  setStartLocation(null);
                  setStartLocationOptions([]);
                  setStartLocationError(null);
                  setError(null);
                }}
                onFocus={() => {
                  if (commuteMode === "fly_then_rent" && place) {
                    setStartLocationQuery("");
                    setStartLocationOptions([]);
                    const controller = new AbortController();
                    locationAbort.current?.abort();
                    locationAbort.current = controller;
                    setStartLocationLoading(true);
                    setStartLocationError(null);
                    void apiSearchRouteLocations(
                      "",
                      {
                        airportOnly: true,
                        destination: place.name,
                        near:
                          place.lat != null && place.lon != null
                            ? { lat: place.lat, lon: place.lon }
                            : null,
                      },
                      controller.signal,
                    )
                      .then((result) => {
                        if (controller.signal.aborted) return;
                        if (result.ok) {
                          setStartLocationOptions(result.results);
                          setStartLocationOpen(true);
                        } else {
                          setStartLocationOptions([]);
                          setStartLocationOpen(false);
                          setStartLocationError(result.message);
                        }
                      })
                      .catch((error: unknown) => {
                        if (controller.signal.aborted) return;
                        setStartLocationError(
                          error instanceof Error
                            ? error.message
                            : "Starting-location search is unavailable.",
                        );
                      })
                      .finally(() => {
                        if (!controller.signal.aborted) {
                          setStartLocationLoading(false);
                        }
                      });
                  } else if (startLocationOptions.length > 0) {
                    setStartLocationOpen(true);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setStartLocationOpen(false);
                }}
              />
              {startLocationOpen && startLocationOptions.length > 0 ? (
                <ul
                  className="combo-list"
                  id="route-location-list"
                  role="listbox"
                >
                  {startLocationOptions.map((option, index) => (
                    <li key={`${option.name}-${option.lat}-${option.lon}-${index}`}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={false}
                        className="combo-option"
                        onClick={() => {
                          setStartLocation(option);
                          setStartLocationQuery(
                            locationLabel(option.name, option.address),
                          );
                          setStartLocationOptions([]);
                          setStartLocationOpen(false);
                          setStartLocationError(null);
                        }}
                      >
                        <span className="combo-name">{option.name}</span>
                        <span className="combo-meta">
                          {option.address || (option.isAirport ? "Airport" : "Map location")}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <p className="hint" aria-live="polite">
              {startLocationLoading
                ? "Searching map locations…"
                : startLocationError ??
                  (startLocationOpen && startLocationOptions.length === 0
                    ? commuteMode === "fly_then_rent"
                      ? "No nearby airports matched. Try another airport name."
                      : "No map locations matched. Try another spelling."
                    : commuteMode === "fly_then_rent"
                      ? "Choose an airport near your destination; the first route starts there."
                      : "Choose a suggestion. The first route starts at this selected location.")}
            </p>
            <p className="hint">
              Location suggestions by{" "}
              <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer">
                Geoapify
              </a>{" "}
              · ©{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
              >
                OpenStreetMap contributors
              </a>
            </p>
          </div>

          <div className="field field-wide">
            <span className="label-text">Mode of travel</span>
            <div className="segmented" role="radiogroup" aria-label="Mode of travel">
              <label className={`segment${commuteMode === "car" ? " segment-on" : ""}`}>
                <input
                  type="radio"
                  name="commuteMode"
                  value="car"
                  checked={commuteMode === "car"}
                  onChange={() => {
                    locationAbort.current?.abort();
                    setCommuteMode("car");
                    setStartLocation(null);
                    setStartLocationQuery("");
                    setStartLocationOptions([]);
                  }}
                />
                Car
              </label>
              <label className={`segment${commuteMode === "fly_then_rent" ? " segment-on" : ""}`}>
                <input
                  type="radio"
                  name="commuteMode"
                  value="fly_then_rent"
                  checked={commuteMode === "fly_then_rent"}
                  onChange={() => {
                    locationAbort.current?.abort();
                    setCommuteMode("fly_then_rent");
                    setStartLocation(null);
                    setStartLocationQuery("");
                    setStartLocationOptions([]);

                    if (place) {
                      const controller = new AbortController();
                      locationAbort.current = controller;
                      setStartLocationLoading(true);
                      setStartLocationError(null);
                      void apiSearchRouteLocations(
                        "",
                        {
                          airportOnly: true,
                          destination: [place.name, place.country].filter(Boolean).join(", "),
                          near:
                            place.lat != null && place.lon != null
                              ? { lat: place.lat, lon: place.lon }
                              : null,
                        },
                        controller.signal,
                      )
                        .then((result) => {
                          if (controller.signal.aborted) return;
                          if (result.ok) {
                            setStartLocationOptions(result.results);
                            setStartLocationOpen(true);
                          } else {
                            setStartLocationOptions([]);
                            setStartLocationOpen(false);
                            setStartLocationError(result.message);
                          }
                        })
                        .catch((error: unknown) => {
                          if (controller.signal.aborted) return;
                          setStartLocationError(
                            error instanceof Error
                              ? error.message
                              : "Starting-location search is unavailable.",
                          );
                        })
                        .finally(() => {
                          if (!controller.signal.aborted) {
                            setStartLocationLoading(false);
                          }
                        });
                    }
                  }}
                />
                Fly, then rent a car
              </label>
            </div>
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
          Optional. Prices are live from Nuitee; booking happens only after you pay.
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

      {agentSteps.length > 0 ? (
        <div className="agent-timeline" aria-live="polite">
          <p className="agent-timeline-title">AI research</p>
          <ol>
            {agentSteps.map((step, i) => (
              <li key={`${step.tool}-${i}`} className={`agent-step agent-step-${step.status}`}>
                <span className="agent-dot" aria-hidden="true" />
                <span>
                  <strong>
                    {step.tool === "research"
                      ? "Research started"
                      : TOOL_LABELS[step.tool] ?? step.tool}
                  </strong>
                  {step.summary ? <em>{step.summary}</em> : null}
                </span>
                <span className="agent-state">
                  {step.status === "running"
                    ? "Working…"
                    : step.status === "ok"
                      ? "Done"
                      : "Failed"}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? <p className="form-notice">{notice}</p> : null}

      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending ? "Researching…" : "Build the itinerary"}
        </button>
        {pending ? (
          <button className="btn btn-ghost" type="button" onClick={cancelRun}>
            Cancel research
          </button>
        ) : null}
        <p className="form-foot">
          One destination · live hotels · {countryName(nationality)} · prices in{" "}
          {currency} · up to a month
        </p>
      </div>
    </form>
  );
}
