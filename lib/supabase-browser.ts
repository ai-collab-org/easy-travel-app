import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

export function createSupabaseBrowserClient(url: string, publishableKey: string) {
  return createClient(url, publishableKey, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: false,
    },
  });
}

export function getSupabaseBrowserClient():
  | { client: SupabaseClient; error: null }
  | { client: null; error: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !publishableKey) {
    return {
      client: null,
      error:
        "Supabase authentication is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    };
  }

  let supabaseUrl: URL;
  try {
    supabaseUrl = new URL(url);
  } catch {
    return {
      client: null,
      error: "NEXT_PUBLIC_SUPABASE_URL must be a valid HTTPS URL.",
    };
  }
  if (
    supabaseUrl.protocol !== "https:" &&
    supabaseUrl.hostname !== "localhost" &&
    supabaseUrl.hostname !== "127.0.0.1"
  ) {
    return {
      client: null,
      error: "NEXT_PUBLIC_SUPABASE_URL must use HTTPS outside local development.",
    };
  }

  browserClient ??= createSupabaseBrowserClient(url, publishableKey);
  return { client: browserClient, error: null };
}

export function authCallbackUrl(origin: string): string {
  return new URL("/auth/callback", origin).toString();
}
