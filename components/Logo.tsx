"use client";

import { useEffect, useRef, useState } from "react";

export default function Logo() {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, []);

  return (
    <span className={`brand-lockup${loaded && !failed ? " brand-lockup-loaded" : ""}`} aria-label="Travio">
      {!loaded || failed ? (
        <span className="brand-word">Travio</span>
      ) : null}
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imgRef}
          src="/brand/travio-logo.png"
          alt="Travio"
          className={`brand-logo${loaded ? " brand-logo-ready" : ""}`}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : null}
    </span>
  );
}
