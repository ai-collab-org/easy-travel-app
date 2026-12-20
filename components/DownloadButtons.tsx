"use client";

import { useState } from "react";
import { apiEmailPlan, exportHref } from "@/lib/api";
import { validEmail } from "@/lib/booking";
import { buildMyMapsKml, hasMyMapsRoutes, myMapsKmlFilename } from "@/lib/maps";
import type { Plan } from "@/lib/plan";

const MAX_MY_MAPS_KML_BYTES = 5_000_000;

export default function DownloadButtons({
  planId,
  plan,
  placeName,
  planStatus,
  actions,
}: {
  planId: string;
  plan: Plan;
  placeName: string;
  planStatus?: "draft" | "pending_approval" | "finalized";
  actions?: React.ReactNode;
}) {
  const pdfAllowed = planStatus === undefined || planStatus === "finalized";
  const [selected, setSelected] = useState<"xlsx" | "pdf" | null>(null);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [format, setFormat] = useState<"xlsx" | "pdf">("xlsx");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mapExportError, setMapExportError] = useState<string | null>(null);

  function downloadMyMapsKml() {
    setMapExportError(null);
    const kml = buildMyMapsKml(plan, placeName);
    if (!kml) {
      setMapExportError("There are no ready routes to include in a map.");
      return;
    }

    const blob = new Blob([kml], {
      type: "application/vnd.google-earth.kml+xml;charset=utf-8",
    });
    if (blob.size > MAX_MY_MAPS_KML_BYTES) {
      setMapExportError(
        "This KML exceeds Google My Maps' 5 MB import limit. Try a shorter trip.",
      );
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = myMapsKmlFilename(placeName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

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
        {pdfAllowed ? (
          <a
            className={`btn ${selected === "pdf" ? "btn-selected" : "btn-ghost"}`}
            href={exportHref(planId, "pdf")}
            aria-current={selected === "pdf" ? "true" : undefined}
            onClick={() => setSelected("pdf")}
          >
            Download PDF
          </a>
        ) : (
          <span
            className="btn btn-ghost btn-disabled"
            aria-disabled="true"
            title="The PDF is available only after the plan is approved."
          >
            Download PDF
          </span>
        )}
        {hasMyMapsRoutes(plan) ? (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={downloadMyMapsKml}
          >
            Download KML for My Maps
          </button>
        ) : null}
        {pdfAllowed ? (
          <button type="button" className="btn btn-ghost" onClick={openEmail}>
            Send to my email
          </button>
        ) : null}
        {actions ? <div className="plan-downloads-actions">{actions}</div> : null}
      </div>

      {mapExportError ? (
        <p className="form-error" role="alert">
          {mapExportError}
        </p>
      ) : null}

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
              {pdfAllowed ? <option value="pdf">PDF</option> : null}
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
