"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CALLERS,
  OUTCOME_LABELS,
  STAGE_LABELS,
  daysBehind,
  formatDay,
  formatInr,
  formatRelative,
  validateOutcome,
  type Loan,
  type Outcome,
  type OutcomeDraft,
} from "@/lib/board";
import { CloseIcon, PhoneIcon } from "./Icons";

type Props = {
  loan: Loan;
  onClose: () => void;
  onSubmit: (loan: Loan, draft: OutcomeDraft) => Promise<string | null>;
};

const OUTCOME_ORDER: Outcome[] = ["no_answer", "spoke", "promise", "settled"];

function localIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function OutcomeDrawer({ loan, onClose, onSubmit }: Props) {
  const [caller, setCaller] = useState(CALLERS[0]);
  const [outcome, setOutcome] = useState<Outcome>("spoke");
  const [note, setNote] = useState("");
  const [promisedDate, setPromisedDate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const minDate = useMemo(() => localIsoDate(new Date()), []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const draft: OutcomeDraft = { caller, outcome, note, promisedDate };
    const validation = validateOutcome(draft);
    if (validation) {
      setFormError(validation);
      return;
    }
    setFormError(null);
    setSaving(true);
    const error = await onSubmit(loan, draft);
    setSaving(false);
    if (error) setFormError(error);
  }

  return (
    <div
      className="overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        <header className="drawer-head">
          <div>
            <p className="drawer-eyebrow">Log a call outcome</p>
            <h2 className="drawer-name" id="drawer-title">
              {loan.borrower_name}
            </h2>
            <p className="drawer-ref">
              {loan.loan_reference} · {loan.phone}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close the call form"
          >
            <CloseIcon />
          </button>
        </header>

        <form className="drawer-body" onSubmit={handleSubmit} noValidate>
          <div className="drawer-summary">
            <div className="drawer-stat">
              <span>Owed</span>
              <strong>{formatInr(Number(loan.amount_owed))}</strong>
            </div>
            <div className="drawer-stat">
              <span>Days behind</span>
              <strong>{daysBehind(loan.due_date)}</strong>
            </div>
            <div className="drawer-stat">
              <span>Stage</span>
              <strong>{STAGE_LABELS[loan.stage]}</strong>
            </div>
          </div>

          <div className="last-note">
            <b>
              Last call · {loan.last_caller ?? "nobody yet"} ·{" "}
              {formatRelative(loan.last_contact_at)}
            </b>
            {loan.last_note ?? "No note has been logged for this loan."}
            {loan.promised_date ? (
              <div className="promise">
                Promised date: {formatDay(loan.promised_date)}
              </div>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="caller">Who made the call</label>
            <select
              id="caller"
              className="select"
              value={caller}
              onChange={(event) => setCaller(event.target.value)}
            >
              {CALLERS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="field-label" style={{ marginBottom: 8 }}>
              What happened
            </legend>
            <div className="outcomes">
              {OUTCOME_ORDER.map((value) => (
                <label className="outcome" key={value}>
                  <input
                    type="radio"
                    name="outcome"
                    value={value}
                    checked={outcome === value}
                    onChange={() => {
                      setOutcome(value);
                      setFormError(null);
                    }}
                  />
                  <span className="outcome-dot" aria-hidden="true" />
                  {OUTCOME_LABELS[value]}
                </label>
              ))}
            </div>
          </fieldset>

          {outcome === "promise" && (
            <div className="field">
              <label htmlFor="promised-date">Date promised</label>
              <input
                id="promised-date"
                className="input"
                type="date"
                min={minDate}
                value={promisedDate}
                onChange={(event) => setPromisedDate(event.target.value)}
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="note">What was said</label>
            <textarea
              id="note"
              className="textarea"
              value={note}
              placeholder="Short, factual note the next caller can act on."
              onChange={(event) => {
                setNote(event.target.value);
                setFormError(null);
              }}
            />
          </div>

          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}

          <div className="drawer-actions">
            <button
              type="button"
              className="btn btn-outline"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <PhoneIcon />
              {saving ? "Saving…" : "Save outcome"}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
