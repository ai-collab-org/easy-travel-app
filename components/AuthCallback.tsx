"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

export default function AuthCallback() {
  const [message, setMessage] = useState("Completing sign-in…");
  const [failed, setFailed] = useState(false);
  const exchangeResult = useRef<
    Promise<{ error: { message: string } | null }> | null
  >(null);
  const [callbackParams] = useState(() => {
    if (typeof window === "undefined") return null;

    const callbackUrl = new URL(window.location.href);
    return {
      providerError:
        callbackUrl.searchParams.get("error_description") ??
        callbackUrl.searchParams.get("error"),
      code: callbackUrl.searchParams.get("code"),
    };
  });

  useEffect(() => {
    let active = true;
    const result = getSupabaseBrowserClient();

    if (!result.client) {
      setFailed(true);
      setMessage(result.error);
      return () => {
        active = false;
      };
    }

    const providerError = callbackParams?.providerError ?? null;
    const code = callbackParams?.code ?? null;
    window.history.replaceState(null, "", "/auth/callback");

    if (providerError) {
      setFailed(true);
      setMessage(`Sign-in was not completed: ${providerError.slice(0, 240)}`);
      return () => {
        active = false;
      };
    }

    if (!code) {
      setFailed(true);
      setMessage("The sign-in callback did not include an authorization code.");
      return () => {
        active = false;
      };
    }

    const exchange =
      (exchangeResult.current ??= result.client.auth.exchangeCodeForSession(code));
    void exchange.then(({ error }) => {
      if (!active) return;
      if (error) {
        setFailed(true);
        setMessage(`Could not complete sign-in: ${error.message}`);
        return;
      }

      window.location.replace("/");
    });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <p className="auth-card-eyebrow">ACCOUNT SIGN-IN</p>
      <h2>{failed ? "Sign-in needs attention." : "One moment."}</h2>
      <p className="auth-intro" role={failed ? "alert" : "status"} aria-live="polite">
        {message}
      </p>
      {failed ? (
        <a className="auth-button auth-button-link" href="/login">
          Return to sign-in
        </a>
      ) : null}
    </div>
  );
}
