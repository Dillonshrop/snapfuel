import { createClient, SupabaseClient } from "@supabase/supabase-js";

export const PHOTO_BUCKET = "snapfuel-photos";
export const FUELINGS_CHANNEL = "snapfuel-fuelings";

let client: SupabaseClient | null = null;

/** Server-only client using the secret key. Never import this from client components. */
export function supabaseAdmin(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set");
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}
