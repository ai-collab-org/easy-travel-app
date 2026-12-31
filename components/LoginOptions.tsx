"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  authCallbackUrl,
  getSupabaseBrowserClient,
} from "@/lib/supabase-browser";

export default function LoginOptions() {
  const [configurationError, setConfigurationError] = useState<string | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [messageError, setMessageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    const result = getSupabaseBrowserClient();
    if (!result.client) {
      setConfigurationError(result.error);
      return;
    }

    let active = true;
    void result.client.auth.getSession().then(async ({ data, error }) => {
      if (!active) return;
      if (error) {
        setMessage(`Could not read the sign-in session: ${error.message}`);
        return;
      }
      if (!data.session) {
        return;
      }

      const { data: userData, error: userError } =
        await result.client.auth.getUser();
      if (!active) return;
      if (userError) {
        setMessage(`Could not verify the sign-in session: ${userError.message}`);
        return;
      }
      if (userData.user) window.location.replace("/");
    });

    return () => {
      active = false;
    };
  }, []);

  async function signInWithEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = getSupabaseBrowserClient();
    if (!result.client) {
      setConfigurationError(result.error);
      return;
    }

    setBusy(true);
    setMessage(null);
    setMessageError(false);
    try {
      const { error } = await result.client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setMessage("Email or password is incorrect, or the email is not confirmed.");
        setMessageError(true);
        return;
      }

      setPassword("");
      window.location.replace("/");
    } catch (error) {
      setMessage(
        `Email sign-in failed: ${error instanceof Error ? error.message : "Unexpected network error."}`,
      );
      setMessageError(true);
    } finally {
      setBusy(false);
    }
  }

  async function signIn() {
    const result = getSupabaseBrowserClient();
    if (!result.client) {
      setConfigurationError(result.error);
      return;
    }

    setBusy(true);
    setMessage(null);
    setMessageError(false);
    try {
      const { error } = await result.client.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: authCallbackUrl(window.location.origin),
        },
      });
      if (error) {
        setMessage(`Google sign-in could not start: ${error.message}`);
        setMessageError(true);
        setBusy(false);
        return;
      }

      setMessage("Redirecting to Google…");
    } catch (error) {
      setBusy(false);
      setMessage(
        `Google sign-in could not start: ${error instanceof Error ? error.message : "Unexpected network error."}`,
      );
      setMessageError(true);
    }
  }

  return (
    <>
      <p className="auth-card-eyebrow">EMAIL SIGN-IN</p>
      <h2>Welcome to Travio.</h2>
      <p className="auth-intro">
        Sign in with your email and password, or continue with Google.
      </p>
      <form className="auth-form" onSubmit={signInWithEmail}>
        <div className="auth-field">
          <label className="auth-label" htmlFor="login-email">
            Email address
          </label>
          <input
            className="auth-input"
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={busy || configurationError !== null}
          />
        </div>
        <div className="auth-field">
          <label className="auth-label" htmlFor="login-password">
            Password
          </label>
          <input
            className="auth-input"
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy || configurationError !== null}
          />
        </div>
        <button
          className="auth-button"
          type="submit"
          disabled={busy || configurationError !== null}
        >
          {busy ? "Signing in…" : "Sign in with email"}
        </button>
      </form>
      <p className="auth-register-link">
        New to Travio? <Link href="/register">Create an account</Link>
      </p>
      <div className="auth-divider" role="separator" aria-label="or">
        <span>or</span>
      </div>
      <button
        className="auth-button auth-button-secondary"
        type="button"
        onClick={signIn}
        disabled={busy || configurationError !== null}
      >
        {busy ? "Please wait…" : "Continue with Google"}
      </button>

      {configurationError ? (
        <p className="auth-message auth-message-error" role="alert">
          {configurationError}
        </p>
      ) : null}
      {message ? (
        <p
          className={`auth-message${messageError ? " auth-message-error" : ""}`}
          role={messageError ? "alert" : "status"}
          aria-live="polite"
        >
          {message}
        </p>
      ) : null}
      <p className="auth-boundary-note">
        Signing in does not make saved trips private or associate them with this
        account.
      </p>
    </>
  );
}
