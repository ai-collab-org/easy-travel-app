export type SupabaseConfig =
  | { ok: true; url: string; key: string }
  | { ok: false; setting: string };

export function readSupabaseConfig(
  env: Record<string, string | undefined> = process.env,
): SupabaseConfig {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url) return { ok: false, setting: "NEXT_PUBLIC_SUPABASE_URL" };
  if (!key) return { ok: false, setting: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" };
  return { ok: true, url, key };
}
