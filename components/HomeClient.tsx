"use client";

import { useState } from "react";
import PlanForm from "@/components/PlanForm";
import PlanView from "@/components/PlanView";
import { prettyDate } from "@/lib/format";
import { earliestPlansPerPlace, type PlanRow } from "@/lib/screen";

function scrollToPlan(id: string) {
  const started = Date.now();
  const scrollWhenReady = () => {
    const target = document.querySelector(`[data-plan-id="${id}"]`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (Date.now() - started < 6000) {
      window.setTimeout(scrollWhenReady, 100);
    }
  };
  scrollWhenReady();
}

export default function HomeClient({ initialRows }: { initialRows: PlanRow[] }) {
  const [rows, setRows] = useState<PlanRow[]>(initialRows);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = selectedId
    ? rows.find((row) => row.id === selectedId) ?? null
    : null;

  function select(row: PlanRow) {
    setRows((prev) =>
      prev.some((item) => item.id === row.id)
        ? prev.map((item) => (item.id === row.id ? row : item))
        : [row, ...prev],
    );
    setSelectedId(row.id);
    scrollToPlan(row.id);
  }

  function updateRow(row: PlanRow) {
    setRows((prev) => prev.map((item) => (item.id === row.id ? row : item)));
  }

  return (
    <>
      <PlanForm onPlanReady={select} />

      {selected ? (
        <PlanView
          row={selected}
          onPlanRefined={select}
          onRowUpdated={updateRow}
          key={selected.id}
        />
      ) : (
        <section className="plan-zero" id="plan" aria-label="Plan results">
          <p className="eyebrow">Your itinerary</p>
          <h2 className="plan-zero-title">No plan loaded yet</h2>
          <p className="plan-zero-body">
            Search results are cleared when the app loads or refreshes. Build
            a new trip above, or open an earlier plan from the list below.
          </p>
        </section>
      )}

      {rows.length > 0 ? (
        <nav className="recent" aria-label="Earlier plans">
          <span className="recent-label">Earlier plans</span>
          <ul>
            {earliestPlansPerPlace(rows)
              .slice(0, 6)
              .map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className={`chip${
                      row.id === selected?.id ? " chip-active" : ""
                    }`}
                    onClick={() => select(row)}
                  >
                    {row.place}
                    <span>{prettyDate(row.start_date)}</span>
                  </button>
                </li>
              ))}
          </ul>
        </nav>
      ) : null}
    </>
  );
}
