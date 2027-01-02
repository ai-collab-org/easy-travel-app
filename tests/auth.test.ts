import assert from "node:assert/strict";
import test from "node:test";
import {
  createSupabaseBrowserClient,
  authCallbackUrl,
} from "../lib/supabase-browser.ts";
import {
  accountDisplayName,
  buildAuthUserMetadata,
} from "../lib/auth-profile.ts";
import { registrationErrorMessage } from "../lib/auth-errors.ts";
import { emailRegistrationSchema } from "../lib/auth-validation.ts";

test("account label prefers the profile name and falls back to email", () => {
  assert.equal(
    accountDisplayName({
      email: "traveler@example.com",
      user_metadata: { full_name: "A. Traveler", name: "Traveler" },
    }),
    "A. Traveler",
  );
  assert.equal(
    accountDisplayName({
      email: "traveler@example.com",
      user_metadata: { full_name: "  ", name: "Traveler" },
    }),
    "Traveler",
  );
  assert.equal(
    accountDisplayName({
      email: "traveler@example.com",
      user_metadata: {},
    }),
    "traveler@example.com",
  );
});

test("registration errors give actionable reasons without exposing raw details", () => {
  assert.match(
    registrationErrorMessage({ code: "signup_disabled" }),
    /Email sign-up is disabled/,
  );
  assert.match(
    registrationErrorMessage({ code: "weak_password" }),
    /password requirements/,
  );
  assert.match(
    registrationErrorMessage({ code: "over_email_send_rate_limit" }),
    /Wait before trying again/,
  );
  assert.match(
    registrationErrorMessage({ code: "unknown_auth_error", status: 400 }),
    /Supabase Auth: unknown_auth_error/,
  );
  assert.doesNotMatch(
    registrationErrorMessage({ code: "unknown_auth_error" }),
    /email@example\.com/i,
  );
});

test("Google sign-in uses the fixed callback and PKCE", async () => {
  const client = createSupabaseBrowserClient(
    "https://travio-test.supabase.co",
    "test-publishable-key",
  );
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: authCallbackUrl("https://travio.example"),
      skipBrowserRedirect: true,
    },
  });

  assert.ifError(error);
  assert.ok(data.url);

  const authorizationUrl = new URL(data.url);
  assert.equal(authorizationUrl.searchParams.get("provider"), "google");
  assert.equal(
    authorizationUrl.searchParams.get("redirect_to"),
    "https://travio.example/auth/callback",
  );
  assert.match(
    authorizationUrl.searchParams.get("code_challenge_method") ?? "",
    /^s256$/i,
  );
  assert.ok(authorizationUrl.searchParams.get("code_challenge"));
});

test("email registration returns to the fixed auth callback", () => {
  assert.equal(
    authCallbackUrl("https://travio.example"),
    "https://travio.example/auth/callback",
  );
});

test("email registration rejects short, mismatched and invalid credentials", () => {
  const valid = {
    firstName: "Ada",
    middleName: "",
    lastName: "Lovelace",
    gender: "",
    dateOfBirth: "",
    address: "",
    email: "traveler@example.com",
    password: "safe-passphrase-123",
    confirmation: "safe-passphrase-123",
  };
  assert.equal(emailRegistrationSchema.safeParse(valid).success, true);
  assert.equal(
    emailRegistrationSchema.safeParse({
      ...valid,
      password: "short",
      confirmation: "short",
    }).success,
    false,
  );
  assert.equal(
    emailRegistrationSchema.safeParse({
      ...valid,
      confirmation: "different-passphrase",
    }).success,
    false,
  );
  assert.equal(
    emailRegistrationSchema.safeParse({
      ...valid,
      email: "not-an-email",
    }).success,
    false,
  );
});

test("registration requires first and last names and accepts optional profile data", () => {
  const valid = {
    firstName: "  Ada ",
    middleName: " Byron ",
    lastName: " Lovelace ",
    gender: "Female",
    dateOfBirth: "1815-12-10",
    address: "12 St James's Square",
    email: "traveler@example.com",
    password: "safe-passphrase-123",
    confirmation: "safe-passphrase-123",
  };
  const parsed = emailRegistrationSchema.safeParse(valid);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.firstName, "Ada");
    assert.equal(parsed.data.middleName, "Byron");
    assert.equal(parsed.data.lastName, "Lovelace");
    assert.equal(parsed.data.gender, "Female");
  }

  for (const field of ["firstName", "lastName"] as const) {
    assert.equal(
      emailRegistrationSchema.safeParse({ ...valid, [field]: "   " }).success,
      false,
    );
  }

  assert.equal(
    emailRegistrationSchema.safeParse({
      ...valid,
      middleName: "",
      gender: "",
      dateOfBirth: "",
      address: "",
    }).success,
    true,
  );
  assert.equal(
    emailRegistrationSchema.safeParse({ ...valid, gender: "Prefer not to say" })
      .success,
    false,
  );
  assert.equal(
    emailRegistrationSchema.safeParse({ ...valid, dateOfBirth: "2023-02-29" })
      .success,
    false,
  );
  assert.equal(
    emailRegistrationSchema.safeParse({ ...valid, dateOfBirth: "2999-01-01" })
      .success,
    false,
  );
});

test("registration maps profile fields to Supabase Auth metadata", () => {
  assert.deepEqual(
    buildAuthUserMetadata({
      firstName: "Ada",
      middleName: "Byron",
      lastName: "Lovelace",
      gender: "Female",
      dateOfBirth: "1815-12-10",
      address: "12 St James's Square",
    }),
    {
      first_name: "Ada",
      middle_name: "Byron",
      last_name: "Lovelace",
      full_name: "Ada Byron Lovelace",
      gender: "Female",
      date_of_birth: "1815-12-10",
      address: "12 St James's Square",
    },
  );
  assert.deepEqual(
    buildAuthUserMetadata({ firstName: "Ada", lastName: "Lovelace" }),
    {
      first_name: "Ada",
      last_name: "Lovelace",
      full_name: "Ada Lovelace",
    },
  );
});
