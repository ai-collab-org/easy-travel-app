import PlanForm from "@/components/PlanForm";
import PlanView from "@/components/PlanView";
import StatePanel from "@/components/StatePanel";
import { readSupabaseConfig } from "@/lib/config";
import { prettyDate } from "@/lib/format";
import { resolveScreen, type PlanRow } from "@/lib/screen";
import { createServerClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const config = readSupabaseConfig();
  let rows: PlanRow[] = [];
  let error: string | null = null;

  if (config.ok) {
    const supabase = createServerClient(config.url, config.key);
    const { data, error: queryError } = await supabase
      .from("plans")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(20);
    if (queryError) error = queryError.message;
    else rows = (data ?? []) as PlanRow[];
  }

  const state = resolveScreen(config, error, rows);
  const params = await searchParams;
  const selected =
    state.kind === "ready"
      ? state.rows.find((row) => row.id === params.plan) ?? state.rows[0]
      : null;

  return (
    <div className="site">
      <header className="site-header">
        <div className="shell header-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 2.5 21 21l-9-4-9 4 9-18.5Z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path d="M12 17v-5" stroke="currentColor" strokeWidth="1.8" />
              </svg>
            </span>
            <span>
              <span className="brand-name">Easy Travel</span>
              <span className="brand-tag">AI itinerary</span>
            </span>
          </div>
          <span className="header-note">Saved plans · Excel & PDF</span>
        </div>
      </header>

      <section className="hero">
        <div className="shell hero-inner">
          <p className="hero-eyebrow">Easy Travel AI Agent App</p>
          <h1 className="hero-title">Plan the days, not just the destination.</h1>
          <p className="hero-sub">
            Pick a place, your dates and your travellers. Get a day-by-day
            itinerary, real hotel photos and live prices, then download it as
            Excel or PDF.
          </p>
        </div>
      </section>

      <main className="shell main">
        {state.kind === "ready" ? <PlanForm /> : null}
        {state.kind !== "ready" ? <StatePanel state={state} /> : null}
        {state.kind === "empty" ? <PlanForm /> : null}

        {selected ? (
          <>
            <PlanView row={selected} />
            {state.kind === "ready" && state.rows.length > 1 ? (
              <nav className="recent" aria-label="Earlier plans">
                <span className="recent-label">Earlier plans</span>
                <ul>
                  {state.rows.slice(0, 6).map((row) => (
                    <li key={row.id}>
                      <a
                        className={`chip${
                          row.id === selected.id ? " chip-active" : ""
                        }`}
                        href={`/?plan=${row.id}`}
                      >
                        {row.place}
                        <span>{prettyDate(row.start_date)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </>
        ) : null}
      </main>

      <footer className="site-footer">
        <div className="shell footer-inner">
          <p>
            Weather data by{" "}
            <a href="https://open-meteo.com/" rel="noreferrer">
              Open-Meteo
            </a>{" "}
            (CC BY 4.0). Daily costs are estimates for one person, excluding the
            hotel. Hotel photos and prices come from Nuitee; nothing is booked.
          </p>
          <p>Easy Travel AI Agent App</p>
        </div>
      </footer>
    </div>
  );
}
