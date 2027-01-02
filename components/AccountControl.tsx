"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { accountDisplayName } from "@/lib/auth-profile";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

export default function AccountControl() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const result = getSupabaseBrowserClient();
    if (!result.client) {
      setMessage(result.error);
      setReady(true);
      return;
    }

    let active = true;
    const {
      data: { subscription },
    } = result.client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
      setReady(true);
      if (!session) setMessage(null);
    });

    void result.client.auth.getSession().then(async ({ data, error }) => {
      if (!active) return;
      if (error) {
        setMessage(`Could not read the account session: ${error.message}`);
        setReady(true);
        return;
      }

      if (!data.session) {
        setUser(null);
        setReady(true);
        return;
      }

      setUser(data.session.user);
      const { data: userData, error: userError } =
        await result.client.auth.getUser();
      if (!active) return;
      if (userError) {
        setMessage(`Could not verify the account: ${userError.message}`);
      } else {
        setUser(userData.user);
      }
      setReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function signOut() {
    const result = getSupabaseBrowserClient();
    if (!result.client) {
      setMessage(result.error);
      return;
    }

    setBusy(true);
    setMessage(null);
    try {
      const { error } = await result.client.auth.signOut({ scope: "local" });
      if (error) {
        setMessage(`Could not sign out: ${error.message}`);
        return;
      }
      setUser(null);
    } catch (error) {
      setMessage(
        `Could not sign out: ${error instanceof Error ? error.message : "Unexpected network error."}`,
      );
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <span className="header-account-loading" role="status">
        Checking account…
      </span>
    );
  }

  if (!user) {
    return (
      <div className="header-account">
        <a className="header-signin" href="/login">
          Sign in
        </a>
        {message ? (
          <span className="header-account-error" role="alert">
            {message}
          </span>
        ) : null}
      </div>
    );
  }

  const accountLabel = accountDisplayName(user);

  return (
    <div className="header-account" aria-label="Signed-in account">
      <svg
        className="header-account-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20c.7-3.5 3.2-5.3 7-5.3s6.3 1.8 7 5.3" />
      </svg>
      <span className="header-account-name" title={user.email ?? accountLabel}>
        {accountLabel}
      </span>
      <button
        className="header-signout"
        type="button"
        onClick={signOut}
        disabled={busy}
        aria-label={`Sign out ${accountLabel}`}
      >
        {busy ? "Signing out…" : "Sign out"}
      </button>
      {message ? (
        <span className="header-account-error" role="alert">
          {message}
        </span>
      ) : null}
    </div>
  );
}
