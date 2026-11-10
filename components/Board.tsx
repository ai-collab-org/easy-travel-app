"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  OUTCOME_LABELS,
  STAGE_LABELS,
  daysBehind,
  formatDay,
  formatInr,
  formatRelative,
  nextStage,
  resolveBoardState,
  resolveConfig,
  splitBoard,
  type HistoryEntry,
  type Loan,
  type Outcome,
  type OutcomeDraft,
} from "@/lib/board";
import StatePanel from "./StatePanel";
import OutcomeDrawer from "./OutcomeDrawer";
import { LogoMark, PhoneIcon } from "./Icons";

const config = resolveConfig({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
});

const supabase: SupabaseClient | null = config.ok
  ? createClient(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

function readableError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "The database request failed without a message.";
}

export default function Board() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  const [activeLoan, setActiveLoan] = useState<Loan | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasRows = useRef(false);

  hasRows.current = loans.length > 0;

  const fetchLoans = useCallback(
    async (background = false) => {
      if (!supabase) return;
      if (!background) setLoading(true);
      try {
        const { data, error: queryError } = await supabase
          .from("loans")
          .select("*")
          .order("created_at", { ascending: true });
        if (queryError) throw queryError;
        setLoans((data ?? []) as Loan[]);
        setError(null);
        setLastSynced(new Date());
      } catch (caught) {
        if (!background || !hasRows.current) {
          setError(readableError(caught));
        }
      } finally {
        if (!background) setLoading(false);
      }
    },
    [supabase],
  );

  useEffect(() => {
    if (supabase) void fetchLoans();
  }, [supabase, fetchLoans]);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel("board-loans-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "loans" },
        () => {
          if (debounce.current) clearTimeout(debounce.current);
          debounce.current = setTimeout(() => void fetchLoans(true), 400);
        },
      )
      .subscribe();

    return () => {
      if (debounce.current) clearTimeout(debounce.current);
      void supabase.removeChannel(channel);
    };
  }, [supabase, fetchLoans]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const split = useMemo(() => splitBoard(loans), [loans]);
  const promisedCount = useMemo(
    () => split.active.filter((loan) => loan.stage === "promised").length,
    [split.active],
  );
  const settledCount = useMemo(
    () => loans.filter((loan) => loan.settled_at !== null).length,
    [loans],
  );

  const state = resolveBoardState({
    configOk: config.ok,
    loading,
    error,
    activeCount: split.active.length,
  });

  const submitOutcome = useCallback(
    async (loan: Loan, draft: OutcomeDraft): Promise<string | null> => {
      if (!supabase) return "The database is not configured.";
      const outcome = draft.outcome as Outcome;
      const stage = nextStage(outcome);
      const timestamp = new Date().toISOString();
      const note = draft.note.trim();
      const history: HistoryEntry[] = [
        ...(Array.isArray(loan.history) ? loan.history : []),
        {
          at: timestamp,
          caller: draft.caller,
          outcome: OUTCOME_LABELS[outcome],
          note,
        },
      ];
      const patch = {
        stage,
        last_caller: draft.caller,
        last_note: note,
        last_contact_at: timestamp,
        promised_date: outcome === "promise" ? draft.promisedDate : null,
        settled_at: outcome === "settled" ? timestamp : loan.settled_at,
        history,
      };

      const { error: writeError } = await supabase
        .from("loans")
        .update(patch)
        .eq("id", loan.id);

      if (writeError) return readableError(writeError);

      setLoans((previous) =>
        previous.map((row) => (row.id === loan.id ? { ...row, ...patch } : row)),
      );
      setActiveLoan(null);
      setToast(
        outcome === "settled"
          ? `Settled. ${formatInr(Number(loan.amount_owed))} removed from the total.`
          : `Outcome logged for ${loan.borrower_name}.`,
      );
      void fetchLoans(true);
      return null;
    },
    [supabase, fetchLoans],
  );

  if (state === "missing_config" && !config.ok) {
    return <StatePanel state="missing_config" missing={config.missing} />;
  }

  if (state === "loading") {
    return <StatePanel state="loading" />;
  }

  if (state === "error") {
    return (
      <StatePanel
        state="error"
        detail={error ?? "No error detail was returned."}
        onRetry={() => void fetchLoans()}
      />
    );
  }

  if (state === "empty") {
    return (
      <StatePanel state="empty" onRetry={() => void fetchLoans()} />
    );
  }

  return (
    <>
      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <LogoMark />
            </span>
            <div>
              <div className="brand-name">Chaseboard</div>
              <div className="brand-sub">Loan follow-up</div>
            </div>
          </div>
          <div className="live-pill" title="Reading live rows from Supabase">
            <span className="live-dot" aria-hidden="true" />
            <span>Live · Supabase</span>
          </div>
        </div>
      </header>

      <section className="summary" aria-labelledby="total-label">
        <div className="shell fade-up">
          <p className="summary-eyebrow">
            Live book
            {lastSynced
              ? ` · synced ${lastSynced.toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}`
              : ""}
          </p>
          <p className="summary-label" id="total-label">
            Money still to be collected
          </p>
          <p className="summary-total">{formatInr(split.totalOutstanding)}</p>
          <div className="summary-meta">
            <div className="summary-stat">
              <strong>{split.active.length}</strong>
              <span>Active loans</span>
            </div>
            <div className="summary-stat is-quiet">
              <strong>{split.quiet.length}</strong>
              <span>Quiet 7+ days</span>
            </div>
            <div className="summary-stat">
              <strong>{promisedCount}</strong>
              <span>Promised to pay</span>
            </div>
            <div className="summary-stat">
              <strong>{settledCount}</strong>
              <span>Settled, off the book</span>
            </div>
          </div>
        </div>
      </section>

      <section className="quiet" aria-labelledby="quiet-title">
        <div className="shell fade-up">
          <div className="quiet-head">
            <div>
              <p className="quiet-eyebrow">Do these first</p>
              <h1 className="quiet-title" id="quiet-title">
                Quiet for a week
              </h1>
              <p className="quiet-copy">
                No call logged in seven days, or never called. They sit here
                until someone reaches them.
              </p>
            </div>
            <span
              className="quiet-count"
              aria-label={`${split.quiet.length} quiet loans`}
            >
              {split.quiet.length}
            </span>
          </div>

          {split.quiet.length === 0 ? (
            <p className="quiet-copy">
              Nothing is quiet today. Every active loan has had a call in the
              last seven days.
            </p>
          ) : (
            <div className="quiet-grid">
              {split.quiet.map((loan) => (
                <article className="quiet-card" key={loan.id}>
                  <div className="quiet-card-top">
                    <div>
                      <h2 className="quiet-name">{loan.borrower_name}</h2>
                      <p className="quiet-ref">
                        {loan.loan_reference} · {loan.phone}
                      </p>
                    </div>
                    <span className="quiet-amount">
                      {formatInr(Number(loan.amount_owed))}
                    </span>
                  </div>
                  <div className="quiet-facts">
                    <span>
                      <strong>{daysBehind(loan.due_date)} days</strong> behind
                    </span>
                    <span>{formatRelative(loan.last_contact_at)}</span>
                    <span>{STAGE_LABELS[loan.stage]}</span>
                  </div>
                  <p className="quiet-note">
                    {loan.last_note ?? "No call has ever been logged."}
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-small"
                    onClick={() => setActiveLoan(loan)}
                  >
                    <PhoneIcon />
                    Log a call
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <main className="board">
        <div className="shell fade-up">
          <div className="board-head">
            <div>
              <h2 className="board-title">In play</h2>
              <p className="board-sub">
                Reached in the last seven days, longest behind first.
              </p>
            </div>
            <span className="board-count">
              {split.chasing.length}{" "}
              {split.chasing.length === 1 ? "loan" : "loans"} in the main list
            </span>
          </div>

          {split.chasing.length === 0 ? (
            <div className="list" style={{ padding: "28px 20px" }}>
              <p className="board-sub">
                Every active loan is on the quiet strip. Log a call and it
                rejoins this list.
              </p>
            </div>
          ) : (
            <div className="list">
              <div className="list-head" aria-hidden="true">
                <span>Borrower</span>
                <span>Days behind</span>
                <span>Amount owed</span>
                <span>Stage</span>
                <span>Last caller</span>
                <span>Last note</span>
                <span />
              </div>
              {split.chasing.map((loan) => (
                <article className="row" key={loan.id}>
                  <div className="cell-borrower">
                    <div className="borrower-name">{loan.borrower_name}</div>
                    <div className="borrower-meta">{loan.loan_reference}</div>
                    <div className="borrower-phone">{loan.phone}</div>
                  </div>
                  <div className="cell-days">
                    <span className="days">
                      {daysBehind(loan.due_date)}
                      <small>days</small>
                    </span>
                  </div>
                  <div className="cell-amount">
                    <span className="amount">
                      {formatInr(Number(loan.amount_owed))}
                    </span>
                  </div>
                  <div className="cell-stage">
                    <span className={`stage stage-${loan.stage}`}>
                      {STAGE_LABELS[loan.stage]}
                    </span>
                  </div>
                  <div className="cell-caller">
                    <div>
                      <div className="caller">{loan.last_caller ?? "—"}</div>
                      <div className="when">
                        {formatRelative(loan.last_contact_at)}
                      </div>
                    </div>
                  </div>
                  <div className="cell-note">
                    <p className={`note${loan.last_note ? "" : " empty"}`}>
                      {loan.last_note ?? "No note yet."}
                    </p>
                    {loan.promised_date ? (
                      <span className="promise">
                        Promised {formatDay(loan.promised_date)}
                      </span>
                    ) : null}
                  </div>
                  <div className="cell-action">
                    <button
                      type="button"
                      className="btn btn-primary btn-small"
                      onClick={() => setActiveLoan(loan)}
                    >
                      <PhoneIcon />
                      Log
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <footer className="foot">
            <span>Chaseboard · internal collections board</span>
            <span>
              Rupee balance, recalculated from active rows. Settled loans leave
              the board.
            </span>
          </footer>
        </div>
      </main>

      {activeLoan && (
        <OutcomeDrawer
          loan={activeLoan}
          onClose={() => setActiveLoan(null)}
          onSubmit={submitOutcome}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}
