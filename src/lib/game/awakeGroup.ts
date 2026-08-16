import type { EnginePlayer, NightGroupPhase } from "./types";

/**
 * Returns the set of living players who are "awake" for a given night group
 * phase: the players with that literal role, PLUS the Joker if the Joker
 * chose to wake with that group. This is the single source of truth for
 * night-phase authorization — used both by the engine (to build the
 * per-phase action rosters) and by the server-side authorization layer (to
 * decide which private realtime channel/state payload a player may see).
 */
export function getAwakeGroup(
  players: EnginePlayer[],
  group: NightGroupPhase
): EnginePlayer[] {
  return players.filter((p) => {
    if (!p.isAlive) return false;
    if (p.role === group) return true;
    if (p.role === "JOKER" && p.jokerGroup === group) return true;
    return false;
  });
}

/** True if the given (alive) player is currently authorized to see `group`'s night UI. */
export function isPlayerInAwakeGroup(
  player: EnginePlayer | undefined,
  group: NightGroupPhase
): boolean {
  if (!player || !player.isAlive) return false;
  if (player.role === group) return true;
  if (player.role === "JOKER" && player.jokerGroup === group) return true;
  return false;
}
