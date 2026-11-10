"use client";

import { BOARD_STATE_COPY, type BoardState } from "@/lib/board";
import { RefreshIcon } from "./Icons";

type StatePanelProps = {
  state: Exclude<BoardState, "ready">;
  missing?: string[];
  detail?: string;
  onRetry?: () => void;
};

export default function StatePanel({
  state,
  missing,
  detail,
  onRetry,
}: StatePanelProps) {
  const copy = BOARD_STATE_COPY[state];

  return (
    <main className="state-wrap">
      <section
        className={`state-card${state === "error" ? " is-error" : ""}`}
        aria-live="polite"
      >
        <p className="state-eyebrow">{copy.eyebrow}</p>
        <h1 className="state-title">{copy.title}</h1>
        <p className="state-body">{copy.body}</p>

        {state === "missing_config" && missing && missing.length > 0 && (
          <div className="state-code">
            {missing.map((name) => (
              <div key={name}>{name}</div>
            ))}
          </div>
        )}

        {state === "error" && detail && <div className="state-code">{detail}</div>}

        {state === "loading" && (
          <div className="state-code">Reaching Supabase…</div>
        )}

        <div className="state-actions">
          {state === "error" && onRetry && (
            <button type="button" className="btn btn-primary" onClick={onRetry}>
              <RefreshIcon />
              Try again
            </button>
          )}
          {state === "empty" && onRetry && (
            <button type="button" className="btn btn-outline" onClick={onRetry}>
              <RefreshIcon />
              Refresh the book
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
