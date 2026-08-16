"use client";

// Small localStorage convenience cache: remembers which player id this
// browser used in a given room, purely so the UI can skip re-asking for a
// name on refresh. This is NOT the security boundary — the server always
// re-derives the real player id from the verified Supabase anonymous
// session (see src/lib/supabase/server.ts getAuthedUserId), so a tampered
// or stale value here can, at worst, cause a redundant re-join prompt.
const KEY_PREFIX = "mafia:room:";

export function rememberPlayer(code: string, playerId: string, displayName: string) {
  try {
    localStorage.setItem(KEY_PREFIX + code.toUpperCase(), JSON.stringify({ playerId, displayName }));
  } catch {
    // localStorage unavailable (private mode, etc.) — non-fatal.
  }
}

export function recallPlayer(code: string): { playerId: string; displayName: string } | null {
  try {
    const raw = localStorage.getItem(KEY_PREFIX + code.toUpperCase());
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function rememberLastRoomCode(code: string) {
  try {
    localStorage.setItem("mafia:lastRoomCode", code.toUpperCase());
  } catch {
    // ignore
  }
}
