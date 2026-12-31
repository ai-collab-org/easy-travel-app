"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { emailRegistrationSchema } from "@/lib/auth-validation";
import { registrationErrorMessage } from "@/lib/auth-errors";
import { buildAuthUserMetadata } from "@/lib/auth-profile";
import {
  authCallbackUrl,
  getSupabaseBrowserClient,
} from "@/lib/supabase-browser";

export default function EmailRegistration() {
  const [configurationError, setConfigurationError] = useState<string | null>(
    null,
  );
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [messageError, setMessageError] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const result = getSupabaseBrowserClient();
    if (!result.client) setConfigurationError(result.error);
  }, []);

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setMessageError(false);

    const fields = emailRegistrationSchema.safeParse({
      firstName,
      middleName,
      lastName,
      gender,
      dateOfBirth,
      address,
      email,
      password,
      confirmation,
    });
    if (!fields.success) {
      setMessage(fields.error.issues[0]?.message ?? "Check your registration details.");
      setMessageError(true);
      return;
    }

    const result = getSupabaseBrowserClient();
    if (!result.client) {
      setConfigurationError(result.error);
      return;
    }

    setBusy(true);
    try {
      const { data, error } = await result.client.auth.signUp({
        email: fields.data.email,
        password: fields.data.password,
        options: {
          emailRedirectTo: authCallbackUrl(window.location.origin),
          data: buildAuthUserMetadata(fields.data),
        },
      });

      if (error) {
        setMessage(registrationErrorMessage(error));
        setMessageError(true);
        return;
      }

      setPassword("");
      setConfirmation("");
      if (data.session) {
        window.location.replace("/");
        return;
      }

      setMessage(
        "Check your inbox for a confirmation link. After confirming your email, return to sign in.",
      );
    } catch (error) {
      setMessage(
        `Registration failed: ${error instanceof Error ? error.message : "Unexpected network error."}`,
      );
      setMessageError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="auth-card-eyebrow">EMAIL REGISTRATION</p>
      <h2>Create your account.</h2>
      <p className="auth-intro">
        Supabase Auth manages your password securely. Travio does not store it.
      </p>
      <form className="auth-form" onSubmit={register}>
        <p className="auth-help">
          First and last name are required. Other profile details are optional
          and saved to your account.
        </p>
        <div className="auth-profile-grid">
          <div className="auth-field">
            <label className="auth-label" htmlFor="register-first-name">
              First name
            </label>
            <input
              className="auth-input"
              id="register-first-name"
              name="firstName"
              type="text"
              autoComplete="given-name"
              maxLength={100}
              required
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              disabled={busy || configurationError !== null}
            />
          </div>
          <div className="auth-field">
            <label className="auth-label" htmlFor="register-middle-name">
              Middle name (optional)
            </label>
            <input
              className="auth-input"
              id="register-middle-name"
              name="middleName"
              type="text"
              autoComplete="additional-name"
              maxLength={100}
              value={middleName}
              onChange={(event) => setMiddleName(event.target.value)}
              disabled={busy || configurationError !== null}
            />
          </div>
          <div className="auth-field">
            <label className="auth-label" htmlFor="register-last-name">
              Last name
            </label>
            <input
              className="auth-input"
              id="register-last-name"
              name="lastName"
              type="text"
              autoComplete="family-name"
              maxLength={100}
              required
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              disabled={busy || configurationError !== null}
            />
          </div>
          <div className="auth-field">
            <label className="auth-label" htmlFor="register-gender">
              Gender (optional)
            </label>
            <select
              className="auth-input"
              id="register-gender"
              name="gender"
              value={gender}
              onChange={(event) => setGender(event.target.value)}
              disabled={busy || configurationError !== null}
            >
              <option value="">Select gender</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div className="auth-field">
            <label className="auth-label" htmlFor="register-dob">
              Date of birth (optional)
            </label>
            <input
              className="auth-input"
              id="register-dob"
              name="dateOfBirth"
              type="date"
              autoComplete="bday"
              max={new Date().toISOString().slice(0, 10)}
              value={dateOfBirth}
              onChange={(event) => setDateOfBirth(event.target.value)}
              disabled={busy || configurationError !== null}
            />
          </div>
          <div className="auth-field auth-profile-field-wide">
            <label className="auth-label" htmlFor="register-address">
              Address (optional)
            </label>
            <textarea
              className="auth-input auth-textarea"
              id="register-address"
              name="address"
              autoComplete="street-address"
              maxLength={500}
              rows={3}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              disabled={busy || configurationError !== null}
            />
          </div>
        </div>
        <div className="auth-field">
          <label className="auth-label" htmlFor="register-email">
            Email address
          </label>
          <input
            className="auth-input"
            id="register-email"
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
          <label className="auth-label" htmlFor="register-password">
            Password
          </label>
          <input
            className="auth-input"
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy || configurationError !== null}
          />
          <span className="auth-help">Use at least 8 characters.</span>
        </div>
        <div className="auth-field">
          <label className="auth-label" htmlFor="register-confirmation">
            Confirm password
          </label>
          <input
            className="auth-input"
            id="register-confirmation"
            name="confirmation"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            disabled={busy || configurationError !== null}
          />
        </div>
        <button
          className="auth-button"
          type="submit"
          disabled={busy || configurationError !== null}
        >
          {busy ? "Creating account…" : "Create account"}
        </button>
      </form>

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

      <p className="auth-register-link">
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
      <p className="auth-boundary-note">
        Registration is optional. Your saved trips are not linked to this
        account.
      </p>
    </>
  );
}
