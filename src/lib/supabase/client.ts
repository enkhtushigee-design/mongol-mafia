"use client";

// Browser-side Supabase client. Uses ONLY the public anon key — it can never
// read or write game tables directly (see supabase/schema.sql: RLS denies
// anon/authenticated on every table). Its two jobs are:
//   1. Maintain an anonymous auth session (no email/password — this is what
//      lets us have "no account system" while still giving the server a
//      real, unforgeable identity to authorize private realtime channels).
//   2. Subscribe to the two kinds of realtime broadcast channels the server
//      publishes to (see src/lib/game/broadcast.ts).

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAnonKey, getSupabaseUrl } from "./env";

let browserClient: SupabaseClient | null = null;

export function getBrowserSupabase(): SupabaseClient {
  if (!browserClient) {
    browserClient = createBrowserClient(getSupabaseUrl(), getSupabaseAnonKey());
  }
  return browserClient;
}

/**
 * Ensures the current browser has a persistent anonymous Supabase session and
 * returns the access token to send with API requests. Supabase persists the
 * session in localStorage automatically, so this is a no-op (just returns the
 * existing token) on every visit after the first — which is exactly what
 * makes reconnect work: the same auth.uid() comes back every time.
 */
export async function ensureAnonymousSession(): Promise<{ userId: string; accessToken: string }> {
  const supabase = getBrowserSupabase();
  const { data: existing } = await supabase.auth.getSession();

  if (existing.session) {
    return { userId: existing.session.user.id, accessToken: existing.session.access_token };
  }

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.session) {
    throw new Error(error?.message ?? "Нэвтрэхэд алдаа гарлаа. Дахин оролдоно уу.");
  }
  return { userId: data.session.user.id, accessToken: data.session.access_token };
}
