import HomeClient from "@/components/HomeClient";
import StatePanel from "@/components/StatePanel";
import Logo from "@/components/Logo";
import AccountControl from "@/components/AccountControl";
import { fetchPlansServer } from "@/lib/api";
import { resolveScreen, type PlanRow } from "@/lib/screen";

export const dynamic = "force-dynamic";

export default async function Home() {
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
          <AccountControl />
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
        {state.kind !== "ready" ? <StatePanel state={state} /> : null}
        {state.kind === "ready" || state.kind === "empty" ? (
          <HomeClient
            initialRows={state.kind === "ready" ? state.rows : []}
          />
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
