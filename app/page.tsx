import PlanForm from "@/components/PlanForm";
import PlanView from "@/components/PlanView";
import StatePanel from "@/components/StatePanel";
import Logo from "@/components/Logo";
import { fetchPlansServer } from "@/lib/api";
import { prettyDate } from "@/lib/format";
import { resolveScreen, type PlanRow } from "@/lib/screen";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const result = await fetchPlansServer();
  let rows: PlanRow[] = [];
  let error: string | null = null;
  const config = result.ok
    ? { ok: true as const }
    : result.setting
      ? { ok: false as const, setting: result.setting }
      : { ok: true as const };
  if (result.ok) rows = result.rows;
  else if (!result.setting) error = result.message ?? "The backend did not answer.";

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
          <a className="brand" href="/" aria-label="Travio home">
            <Logo />
          </a>
          <nav className="site-nav" aria-label="Main">
            <a href="#plan">Plan a trip</a>
            <a href="#hotels">Hotels</a>
            <a href="#downloads">Downloads</a>
          </nav>
          <span className="header-note">Live hotels · Excel & PDF</span>
        </div>
      </header>

      <section className="hero">
        <div className="shell hero-inner">
          <p className="hero-eyebrow">Travio · live hotel prices</p>
          <h1 className="hero-title">Plan the days, not just the destination.</h1>
          <p className="hero-sub">
            Pick a place, your dates and travellers. Compare live hotel prices
            in your currency, then take the plan with you as Excel or PDF.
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
            /{" "}
            <a href="https://www.met.no/" rel="noreferrer">
              MET Norway
            </a>{" "}
            (CC BY 4.0). Daily costs are estimates for one person, excluding the
            hotel. Hotel photos and prices come from Nuitee; a booking is created only after you pay and add traveller details.
          </p>
          <p>Travio</p>
        </div>
      </footer>
    </div>
  );
}
