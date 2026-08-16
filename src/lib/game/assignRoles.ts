import { getRoleDistribution } from "./roleDistribution";
import type { EnginePlayer, Role } from "./types";

/** Fisher-Yates shuffle. Accepts an injectable RNG so tests can be deterministic. */
export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Randomly assigns roles to players according to the predefined role
 * distribution table for players.length. Never lets the client choose its
 * own role — this is always called server-side.
 */
export function assignRoles(
  players: EnginePlayer[],
  rng: () => number = Math.random
): EnginePlayer[] {
  const dist = getRoleDistribution(players.length);
  const roles: Role[] = [
    ...Array(dist.joker).fill("JOKER"),
    ...Array(dist.hulgaich).fill("HULGAICH"),
    ...Array(dist.police).fill("POLICE"),
    ...Array(dist.doctor).fill("DOCTOR"),
    ...Array(dist.citizen).fill("CITIZEN"),
  ];
  const shuffledRoles = shuffle(roles, rng);
  const shuffledPlayers = shuffle(players, rng);

  const roleByPlayerId = new Map<string, Role>();
  shuffledPlayers.forEach((p, i) => roleByPlayerId.set(p.id, shuffledRoles[i]));

  return players.map((p) => ({
    ...p,
    role: roleByPlayerId.get(p.id) ?? null,
    jokerGroup: roleByPlayerId.get(p.id) === "JOKER" ? null : null,
    revealedRole: null,
  }));
}
