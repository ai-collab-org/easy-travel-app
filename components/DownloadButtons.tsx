"use client";

import { useState } from "react";

export default function DownloadButtons({ planId }: { planId: string }) {
  const [selected, setSelected] = useState<"xlsx" | "pdf" | null>(null);

  return (
    <div className="plan-downloads" aria-label="Download this plan">
      <a
        className={`btn ${selected === "xlsx" ? "btn-selected" : "btn-ghost"}`}
        href={`/api/export/${planId}?format=xlsx`}
        aria-current={selected === "xlsx" ? "true" : undefined}
        onClick={() => setSelected("xlsx")}
      >
        Download Excel
      </a>
      <a
        className={`btn ${selected === "pdf" ? "btn-selected" : "btn-ghost"}`}
        href={`/api/export/${planId}?format=pdf`}
        aria-current={selected === "pdf" ? "true" : undefined}
        onClick={() => setSelected("pdf")}
      >
        Download PDF
      </a>
    </div>
  );
}
