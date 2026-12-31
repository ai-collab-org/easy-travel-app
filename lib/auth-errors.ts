type RegistrationAuthError = {
  code?: string;
  status?: number;
};

export function registrationErrorMessage(
  error: RegistrationAuthError,
): string {
  switch (error.code) {
    case "signup_disabled":
      return "Email sign-up is disabled in Supabase Auth. Ask the project owner to enable it.";
    case "weak_password":
      return "The password does not meet the Supabase project's password requirements.";
    case "email_address_invalid":
      return "Supabase rejected the email address. Check it and try again.";
    case "over_email_send_rate_limit":
      return "Too many confirmation emails were requested. Wait before trying again.";
    case "email_exists":
    case "user_already_exists":
      return "Could not create the account. If you already registered this address, try signing in instead.";
    default: {
      const reason = error.code ?? (error.status ? `HTTP ${error.status}` : "unknown error");
      return `Could not create the account (Supabase Auth: ${reason}). Check the email and password requirements and project Auth settings.`;
    }
  }
}
