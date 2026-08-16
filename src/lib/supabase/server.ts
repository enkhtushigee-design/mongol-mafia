import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServiceRoleKey, getSupabaseUrl } from "./env";

let serviceClient: SupabaseClient | null = null;

/**
 * Service-role Supabase client — bypasses RLS entirely. This is the ONLY
 * client allowed to read/write game tables. It must never be imported from
 * client components; the `server-only` import above makes any accidental
 * client-bundle usage a build-time error.
 */
export function getServiceSupabase(): SupabaseClient {
  if (!serviceClient) {
    serviceClient = createClient(getSupabaseUrl(), getSupabaseServiceRoleKey(), {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return serviceClient;
}

/**
 * Verifies a bearer access token (sent by the browser from its anonymous
 * Supabase session) and returns the authenticated user id. Every mutating
 * API route calls this first — the server never trusts a client-supplied
 * playerId/userId without verifying the token that's supposed to own it.
 */
export async function getAuthedUserId(request: Request): Promise<string> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    throw new Response(JSON.stringify({ error: "Нэвтрээгүй байна." }), { status: 401 });
  }
  const supabase = getServiceSupabase();
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    throw new Response(JSON.stringify({ error: "Нэвтрэлт хүчингүй байна." }), { status: 401 });
  }
  return data.user.id;
}
