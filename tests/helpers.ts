import type { EnginePlayer, JokerGroup, Role, RoomState } from "@/lib/game/types";
import { createInitialRoomState, addPlayer, setPlayerReady } from "@/lib/game/engine";

export const NOW = "2026-01-01T00:00:00.000Z";

export function makePlayer(id: string, displayName: string): EnginePlayer {
  return {
    id,
    displayName,
    isAlive: true,
    isReady: false,
    connected: true,
    role: null,
    jokerGroup: null,
    revealedRole: null,
  };
}

/** For tests that need an exact, hand-picked role layout instead of random assignment. */
export function makePlayerWithRole(
  id: string,
  displayName: string,
  role: Role,
  jokerGroup: JokerGroup | null = null
): EnginePlayer {
  return { ...makePlayer(id, displayName), role, jokerGroup };
}

/** Deterministic RNG for reproducible test assertions. */
export function seededRng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** Builds an IN_PROGRESS room with a hand-picked role layout (bypassing random assignment). */
export function makeInProgressRoom(players: EnginePlayer[]): RoomState {
  let state = createInitialRoomState("room-1", "ABC123", NOW);
  state = { ...state, players, status: "IN_PROGRESS", phase: "ROLE_SETUP" };
  return state;
}

export function makeRoomWithPlayers(count: number, allReady = true): RoomState {
  let state = createInitialRoomState("room-1", "ABC123", NOW);
  for (let i = 0; i < count; i++) {
    state = addPlayer(state, makePlayer(`p${i}`, `Player${i}`));
  }
  if (allReady) {
    for (let i = 0; i < count; i++) {
      state = setPlayerReady(state, `p${i}`, true);
    }
  }
  return state;
}
