"use client";

import { useState } from "react";
import { apiEmailPlan, exportHref } from "@/lib/api";
import { validEmail } from "@/lib/booking";

export default function DownloadButtons({ planId }: { planId: string }) {
  const [selected, setSelected] = useState<"xlsx" | "pdf" | null>(null);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [format, setFormat] = useState<"xlsx" | "pdf">("xlsx");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function openEmail() {
    setFormat(selected ?? "xlsx");
    setMessage(null);
    setError(null);
    setOpen(true);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validEmail(email)) {
      setError("Enter a valid email address.");
      return;
    }
    setSending(true);
    setError(null);
    setMessage(null);
    try {
      const result = await apiEmailPlan(planId, email.trim(), format);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setMessage(`Sent to ${result.email}.`);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="plan-downloads-wrap">
      <div className="plan-downloads" id="downloads" aria-label="Download this plan">
        <a
          className={`btn ${selected === "xlsx" ? "btn-selected" : "btn-ghost"}`}
          href={exportHref(planId, "xlsx")}
          aria-current={selected === "xlsx" ? "true" : undefined}
          onClick={() => setSelected("xlsx")}
        >
          Download Excel
        </a>
        <a
          className={`btn ${selected === "pdf" ? "btn-selected" : "btn-ghost"}`}
          href={exportHref(planId, "pdf")}
          aria-current={selected === "pdf" ? "true" : undefined}
          onClick={() => setSelected("pdf")}
        >
          Download PDF
        </a>
        <button type="button" className="btn btn-ghost" onClick={openEmail}>
          Send to my email
        </button>
      </div>

      {open ? (
        <form className="email-send" onSubmit={(event) => void submit(event)}>
          <div className="field">
            <label htmlFor={`email-${planId}`}>Email address</label>
            <input
              id={`email-${planId}`}
              className="input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>
          <div className="field">
            <label htmlFor={`format-${planId}`}>File</label>
            <select
              id={`format-${planId}`}
              className="input"
              value={format}
              onChange={(event) =>
                setFormat(event.target.value === "pdf" ? "pdf" : "xlsx")
              }
            >
              <option value="xlsx">Excel</option>
              <option value="pdf">PDF</option>
            </select>
          </div>
          <div className="email-send-actions">
            <button type="submit" className="btn btn-primary" disabled={sending}>
              {sending ? "Sending…" : "Send"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setOpen(false)}
              disabled={sending}
            >
              Cancel
            </button>
          </div>
          {message ? (
            <p className="form-notice" role="status">
              {message}
            </p>
          ) : null}
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
