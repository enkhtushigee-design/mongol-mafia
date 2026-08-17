// =====================================================================================
// Server-authoritative Mafia game engine — pure functions only.
//
// Every function here takes a RoomState (plain data, no DB/Supabase types) and returns
// a NEW RoomState (or throws GameEngineError for invalid transitions). This makes the
// entire rule set unit-testable without a database or network — see tests/*.test.ts.
//
// The DB repository layer (src/lib/game/repository.ts) is the only place that knows
// about Postgres: it loads a RoomState from Supabase, calls these functions, persists
// the result, and publishes authorized realtime payloads (src/lib/game/authorize.ts +
// src/lib/game/broadcast.ts). No game rule lives in a UI component or API route body.
// =====================================================================================

import { assignRoles } from "./assignRoles";
import { getAwakeGroup } from "./awakeGroup";
import { MAX_PLAYERS, MIN_PLAYERS, getRoleDistribution } from "./roleDistribution";
import { tallyVotes } from "./voting";
import { checkWinCondition } from "./winConditions";
import {
  DEFAULT_SETTINGS,
  GameEngineError,
  emptyNightActions,
  type EnginePlayer,
  type JokerGroup,
  type NightGroupPhase,
  type RoomState,
  type Winner,
} from "./types";

// Display durations for non-interactive transitional screens.
export const ROLE_REVEAL_SECONDS = 10;
export const JOKER_SETUP_SECONDS = 45;
export const NIGHT_INTRO_SECONDS = 4;
export const MORNING_SECONDS = 8;
export const VOTE_RESULT_SECONDS = 8;
export const COUNTDOWN_SECONDS = 5;

function addSeconds(iso: string, seconds: number): string {
  return new Date(new Date(iso).getTime() + seconds * 1000).toISOString();
}

function requirePlayer(state: RoomState, playerId: string): EnginePlayer {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) throw new GameEngineError("PLAYER_NOT_FOUND", "Тоглогч олдсонгүй.");
  return player;
}

// ---------------------------------------------------------------------------
// Room / lobby
// ---------------------------------------------------------------------------

export function createInitialRoomState(id: string, code: string, now: string): RoomState {
  return {
    id,
    code,
    status: "LOBBY",
    phase: "LOBBY",
    dayNumber: 0,
    nightNumber: 0,
    phaseStartedAt: now,
    phaseEndsAt: null,
    settings: { ...DEFAULT_SETTINGS },
    players: [],
    nightActions: emptyNightActions(),
    pendingHulgaichTarget: null,
    pendingDoctorTarget: null,
    votes: [],
    winner: null,
    lastNightResult: null,
    lastPoliceResult: null,
    lastVoteResult: null,
    roundSeed: 1,
  };
}

/** Validates whether `displayName` may join this room right now. Throws if not. */
export function assertCanJoinRoom(state: RoomState, displayName: string): void {
  if (state.status !== "LOBBY") {
    throw new GameEngineError("ROOM_NOT_JOINABLE", "Энэ тоглоом аль хэдийн эхэлсэн байна.");
  }
  const trimmed = displayName.trim();
  if (trimmed.length === 0) {
    throw new GameEngineError("NAME_REQUIRED", "Нэрээ оруулна уу.");
  }
  if (trimmed.length > 24) {
    throw new GameEngineError("NAME_TOO_LONG", "Нэр хэт урт байна.");
  }
  if (state.players.length >= MAX_PLAYERS) {
    throw new GameEngineError("ROOM_FULL", "Өрөө дүүрсэн байна.");
  }
  const nameTaken = state.players.some(
    (p) => p.displayName.toLowerCase() === trimmed.toLowerCase()
  );
  if (nameTaken) {
    throw new GameEngineError("NAME_TAKEN", "Энэ нэр аль хэдийн ашиглагдсан байна.");
  }
}

export function addPlayer(state: RoomState, player: EnginePlayer): RoomState {
  return { ...state, players: [...state.players, player] };
}

/**
 * Voluntary "leave the room" before the game has actually started. Only
 * allowed while status is still LOBBY (covers both the LOBBY and COUNTDOWN
 * phases — startGame() is what flips status to IN_PROGRESS) — removing a
 * player mid-game would invalidate the role-distribution counts and the
 * win-condition math, and isn't something the spec asks for. A player who
 * wants out after the game has started just stops participating; the API
 * route enforces this and returns a clear error otherwise.
 */
export function removePlayer(state: RoomState, playerId: string): RoomState {
  requirePlayer(state, playerId);
  if (state.status !== "LOBBY") {
    throw new GameEngineError(
      "GAME_IN_PROGRESS",
      "Тоглоом эхэлсэн тул одоо өрөөнөөс гарах боломжгүй."
    );
  }
  const players = state.players.filter((p) => p.id !== playerId);
  return {
    ...state,
    players,
    // If the countdown was running on the strength of everyone being ready,
    // losing a player invalidates that — fall back to a plain lobby so the
    // remaining players see an accurate ready count instead of a stale timer.
    phase: "LOBBY",
    phaseEndsAt: null,
  };
}

export function setPlayerReady(state: RoomState, playerId: string, ready: boolean): RoomState {
  requirePlayer(state, playerId);
  return {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? { ...p, isReady: ready } : p)),
  };
}

export function setPlayerConnected(state: RoomState, playerId: string, connected: boolean): RoomState {
  return {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? { ...p, connected } : p)),
  };
}

/** Ready-to-start condition: >= MIN_PLAYERS total, and every connected player is ready. */
export function isReadyToStart(state: RoomState): boolean {
  if (state.status !== "LOBBY") return false;
  if (state.players.length < MIN_PLAYERS) return false;
  const connected = state.players.filter((p) => p.connected);
  if (connected.length < MIN_PLAYERS) return false;
  return connected.every((p) => p.isReady);
}

export function startCountdown(state: RoomState, now: string): RoomState {
  if (!isReadyToStart(state)) {
    throw new GameEngineError("NOT_READY", "Бүх тоглогч бэлэн болоогүй байна.");
  }
  return {
    ...state,
    phase: "COUNTDOWN",
    phaseStartedAt: now,
    phaseEndsAt: addSeconds(now, COUNTDOWN_SECONDS),
  };
}

// ---------------------------------------------------------------------------
// Game start / role assignment / Joker setup
// ---------------------------------------------------------------------------

export function startGame(state: RoomState, now: string, rng: () => number = Math.random): RoomState {
  if (state.status !== "LOBBY") {
    throw new GameEngineError("ALREADY_STARTED", "Тоглоом аль хэдийн эхэлсэн байна.");
  }
  const count = state.players.length;
  if (count < MIN_PLAYERS || count > MAX_PLAYERS) {
    throw new GameEngineError(
      "INVALID_PLAYER_COUNT",
      `${MIN_PLAYERS}-${MAX_PLAYERS} тоглогч байх ёстой.`
    );
  }
  getRoleDistribution(count); // throws if the table has no entry / is inconsistent

  const players = assignRoles(state.players, rng);

  return {
    ...state,
    status: "IN_PROGRESS",
    phase: "ROLE_SETUP",
    dayNumber: 0,
    nightNumber: 0,
    phaseStartedAt: now,
    phaseEndsAt: addSeconds(now, ROLE_REVEAL_SECONDS),
    players,
    nightActions: emptyNightActions(),
    pendingHulgaichTarget: null,
    pendingDoctorTarget: null,
    votes: [],
    winner: null,
    lastNightResult: null,
    lastPoliceResult: null,
    lastVoteResult: null,
  };
}

/** Called after ROLE_SETUP's display timer elapses. Branches to Joker setup or straight to night. */
export function afterRoleReveal(state: RoomState, now: string): RoomState {
  const joker = state.players.find((p) => p.role === "JOKER");
  if (joker) {
    return {
      ...state,
      phase: "JOKER_SETUP",
      phaseStartedAt: now,
      phaseEndsAt: addSeconds(now, JOKER_SETUP_SECONDS),
    };
  }
  return startNight(state, now);
}

const VALID_JOKER_GROUPS: JokerGroup[] = ["HULGAICH", "DOCTOR", "POLICE", "SLEEP"];

export function setupJoker(
  state: RoomState,
  playerId: string,
  jokerGroup: JokerGroup,
  now: string
): RoomState {
  if (state.phase !== "JOKER_SETUP") {
    throw new GameEngineError("WRONG_PHASE", "Одоо Joker-ийн сонголт хийх цаг биш байна.");
  }
  const player = requirePlayer(state, playerId);
  if (player.role !== "JOKER") {
    throw new GameEngineError("NOT_JOKER", "Зөвхөн Joker энэ сонголтыг хийнэ.");
  }
  if (!VALID_JOKER_GROUPS.includes(jokerGroup)) {
    throw new GameEngineError("INVALID_JOKER_GROUP", "Буруу сонголт.");
  }
  const nextState: RoomState = {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? { ...p, jokerGroup } : p)),
  };
  return startNight(nextState, now);
}

/** Fallback if the Joker doesn't choose within JOKER_SETUP_SECONDS: default to SLEEP. */
export function forceJokerSleepIfExpired(state: RoomState, now: string): RoomState {
  if (state.phase !== "JOKER_SETUP") return state;
  const joker = state.players.find((p) => p.role === "JOKER");
  if (!joker) return startNight(state, now);
  return setupJoker(state, joker.id, "SLEEP", now);
}

// ---------------------------------------------------------------------------
// Night sequence
// ---------------------------------------------------------------------------

export function startNight(state: RoomState, now: string): RoomState {
  return {
    ...state,
    nightNumber: state.nightNumber + 1,
    phase: "NIGHT_INTRO",
    phaseStartedAt: now,
    phaseEndsAt: addSeconds(now, NIGHT_INTRO_SECONDS),
    nightActions: emptyNightActions(),
    pendingHulgaichTarget: null,
    pendingDoctorTarget: null,
    lastPoliceResult: null,
    lastNightResult: null,
  };
}

function startNightGroupPhase(
  state: RoomState,
  group: NightGroupPhase,
  phase: "HULGAICH_PHASE" | "DOCTOR_PHASE" | "POLICE_PHASE",
  now: string
): RoomState {
  const awake = getAwakeGroup(state.players, group);
  return {
    ...state,
    phase,
    phaseStartedAt: now,
    phaseEndsAt: addSeconds(now, state.settings.nightActionSeconds),
    nightActions: {
      ...state.nightActions,
      [group]: awake.map((p) => ({ playerId: p.id, targetPlayerId: null, confirmed: false })),
    },
  };
}

// Each start*Phase function skips itself (cascading to the next stage of the
// night sequence right away) if nobody would actually be awake for it — e.g.
// the sole Эмч has already died and no Joker is standing in for that group.
// Without this, the game would silently sit at a phase nobody can act in
// until its full timeout elapsed instead of just moving on.
export function startHulgaichPhase(state: RoomState, now: string): RoomState {
  const next = startNightGroupPhase(state, "HULGAICH", "HULGAICH_PHASE", now);
  if (next.nightActions.HULGAICH.length === 0) return startDoctorPhase(state, now);
  return next;
}
export function startDoctorPhase(state: RoomState, now: string): RoomState {
  const next = startNightGroupPhase(state, "DOCTOR", "DOCTOR_PHASE", now);
  if (next.nightActions.DOCTOR.length === 0) return startPolicePhase(state, now);
  return next;
}
export function startPolicePhase(state: RoomState, now: string): RoomState {
  const next = startNightGroupPhase(state, "POLICE", "POLICE_PHASE", now);
  if (next.nightActions.POLICE.length === 0) return resolveNight(state, now);
  return next;
}

/** Select (or change) a target during a night group phase. Resets that actor's confirmation. */
export function submitNightTarget(
  state: RoomState,
  group: NightGroupPhase,
  playerId: string,
  targetPlayerId: string
): RoomState {
  const expectedPhase = `${group}_PHASE`;
  if (state.phase !== expectedPhase) {
    throw new GameEngineError("WRONG_PHASE", "Одоо энэ үйлдлийг хийх боломжгүй байна.");
  }
  const roster = state.nightActions[group];
  const entry = roster.find((e) => e.playerId === playerId);
  if (!entry) {
    throw new GameEngineError("NOT_AWAKE", "Та одоо сэрээгүй байна.");
  }
  const target = state.players.find((p) => p.id === targetPlayerId);
  if (!target || !target.isAlive) {
    throw new GameEngineError("INVALID_TARGET", "Буруу сонголт.");
  }
  const selfTargetAllowed = group === "DOCTOR" && state.settings.doctorCanSelfProtect;
  if (targetPlayerId === playerId && !selfTargetAllowed) {
    throw new GameEngineError("SELF_TARGET_NOT_ALLOWED", "Өөрийгөө сонгох боломжгүй.");
  }
  return {
    ...state,
    nightActions: {
      ...state.nightActions,
      [group]: roster.map((e) =>
        e.playerId === playerId ? { ...e, targetPlayerId, confirmed: false } : e
      ),
    },
  };
}

export function confirmNightAction(
  state: RoomState,
  group: NightGroupPhase,
  playerId: string
): RoomState {
  const expectedPhase = `${group}_PHASE`;
  if (state.phase !== expectedPhase) {
    throw new GameEngineError("WRONG_PHASE", "Одоо энэ үйлдлийг хийх боломжгүй байна.");
  }
  const roster = state.nightActions[group];
  const entry = roster.find((e) => e.playerId === playerId);
  if (!entry) {
    throw new GameEngineError("NOT_AWAKE", "Та одоо сэрээгүй байна.");
  }
  if (!entry.targetPlayerId) {
    throw new GameEngineError("NO_TARGET_SELECTED", "Эхлээд хэн нэгнийг сонгоно уу.");
  }
  return {
    ...state,
    nightActions: {
      ...state.nightActions,
      [group]: roster.map((e) => (e.playerId === playerId ? { ...e, confirmed: true } : e)),
    },
  };
}

export interface ConsensusCheck {
  resolved: boolean;
  conflict: boolean;
  target: string | null;
}

/** Has this awake group unanimously confirmed the SAME target? */
export function checkGroupConsensus(state: RoomState, group: NightGroupPhase): ConsensusCheck {
  const roster = state.nightActions[group];
  if (roster.length === 0) return { resolved: false, conflict: false, target: null };
  const allConfirmed = roster.every((e) => e.confirmed && e.targetPlayerId);
  const targets = new Set(roster.map((e) => e.targetPlayerId));
  if (allConfirmed && targets.size === 1) {
    return { resolved: true, conflict: false, target: roster[0].targetPlayerId };
  }
  const confirmedTargets = new Set(roster.filter((e) => e.confirmed).map((e) => e.targetPlayerId));
  return { resolved: false, conflict: confirmedTargets.size > 1, target: null };
}

export function resolveHulgaichPhase(state: RoomState): RoomState {
  const consensus = checkGroupConsensus(state, "HULGAICH");
  if (!consensus.resolved || !consensus.target) {
    throw new GameEngineError("NOT_RESOLVED", "Бүх Хулгайч нэг хүнийг сонгоогүй байна.");
  }
  return { ...state, pendingHulgaichTarget: consensus.target };
}

export function resolveDoctorPhase(state: RoomState): RoomState {
  const consensus = checkGroupConsensus(state, "DOCTOR");
  if (!consensus.resolved || !consensus.target) {
    throw new GameEngineError("NOT_RESOLVED", "Бүх Эмч нэг хүнийг сонгоогүй байна.");
  }
  return { ...state, pendingDoctorTarget: consensus.target };
}

export function resolvePolicePhase(state: RoomState): RoomState {
  const consensus = checkGroupConsensus(state, "POLICE");
  if (!consensus.resolved || !consensus.target) {
    throw new GameEngineError("NOT_RESOLVED", "Бүх Цагдаа нэг хүнийг сонгоогүй байна.");
  }
  const target = requirePlayer(state, consensus.target);
  return {
    ...state,
    lastPoliceResult: {
      nightNumber: state.nightNumber,
      targetPlayerId: target.id,
      isHulgaich: target.role === "HULGAICH",
    },
  };
}

/** Pure helper: marks a player dead and reveals their role. Used by night + vote resolution. */
export function eliminatePlayer(players: EnginePlayer[], playerId: string): EnginePlayer[] {
  return players.map((p) => (p.id === playerId ? { ...p, isAlive: false, revealedRole: p.role } : p));
}

/** "ХОТ СЭРЭЭРЭЙ" — resolves the Хулгайч kill against the Эмч protection. */
export function resolveNight(state: RoomState, now: string): RoomState {
  const killTarget = state.pendingHulgaichTarget;
  const protectedId = state.pendingDoctorTarget;
  let players = state.players;
  let killedPlayerId: string | null = null;
  let killedRole: EnginePlayer["role"] = null;

  if (killTarget && killTarget !== protectedId) {
    const victim = requirePlayer(state, killTarget);
    players = eliminatePlayer(players, killTarget);
    killedPlayerId = killTarget;
    killedRole = victim.role;
  }

  const winner = checkWinCondition(players, "NIGHT", null);
  const midState: RoomState = {
    ...state,
    players,
    lastNightResult: { nightNumber: state.nightNumber, killedPlayerId, killedRole },
    pendingHulgaichTarget: null,
    pendingDoctorTarget: null,
  };

  if (winner) {
    return endGame(midState, winner, now);
  }

  return {
    ...midState,
    phase: "MORNING",
    phaseStartedAt: now,
    phaseEndsAt: addSeconds(now, MORNING_SECONDS),
  };
}

// ---------------------------------------------------------------------------
// Discussion / voting
// ---------------------------------------------------------------------------

export function startDiscussion(state: RoomState, now: string): RoomState {
  return {
    ...state,
    phase: "DISCUSSION",
    dayNumber: state.dayNumber + 1,
    lastPoliceResult: null,
    phaseStartedAt: now,
    phaseEndsAt: addSeconds(now, state.settings.discussionSeconds),
  };
}

export function startVoting(state: RoomState, now: string): RoomState {
  return {
    ...state,
    phase: "VOTING",
    votes: [],
    phaseStartedAt: now,
    phaseEndsAt: addSeconds(now, state.settings.votingSeconds),
  };
}

export function submitVote(state: RoomState, voterId: string, targetId: string): RoomState {
  if (state.phase !== "VOTING") {
    throw new GameEngineError("WRONG_PHASE", "Одоо санал өгөх боломжгүй байна.");
  }
  const voter = requirePlayer(state, voterId);
  if (!voter.isAlive) {
    throw new GameEngineError("DEAD_CANNOT_VOTE", "Нас барсан тоглогч санал өгөх боломжгүй.");
  }
  const target = requirePlayer(state, targetId);
  if (!target.isAlive) {
    throw new GameEngineError("INVALID_TARGET", "Буруу сонголт.");
  }
  if (voterId === targetId) {
    throw new GameEngineError("SELF_VOTE_NOT_ALLOWED", "Өөртөө санал өгөх боломжгүй.");
  }
  const withoutPriorVote = state.votes.filter((v) => v.voterId !== voterId);
  return { ...state, votes: [...withoutPriorVote, { voterId, targetPlayerId: targetId }] };
}

export function allLivingPlayersVoted(state: RoomState): boolean {
  const livingIds = state.players.filter((p) => p.isAlive).map((p) => p.id);
  const votedIds = new Set(state.votes.map((v) => v.voterId));
  return livingIds.length > 0 && livingIds.every((id) => votedIds.has(id));
}

export function resolveVotes(state: RoomState, now: string): RoomState {
  const result = tallyVotes(state.votes, state.dayNumber);
  let players = state.players;
  if (result.eliminatedPlayerId) {
    players = eliminatePlayer(players, result.eliminatedPlayerId);
  }
  const winner = checkWinCondition(players, "VOTE", result.eliminatedPlayerId);
  const midState: RoomState = { ...state, players, lastVoteResult: result };

  if (winner) {
    return endGame(midState, winner, now);
  }

  return {
    ...midState,
    phase: "VOTE_RESULT",
    phaseStartedAt: now,
    phaseEndsAt: addSeconds(now, VOTE_RESULT_SECONDS),
  };
}

// ---------------------------------------------------------------------------
// Win / end / reset
// ---------------------------------------------------------------------------

export { checkWinCondition } from "./winConditions";

export function endGame(state: RoomState, winner: Winner, now: string): RoomState {
  return {
    ...state,
    status: "GAME_OVER",
    phase: "GAME_OVER",
    winner,
    phaseStartedAt: now,
    phaseEndsAt: null,
  };
}

export function resetGame(state: RoomState, now: string): RoomState {
  return {
    ...state,
    status: "LOBBY",
    phase: "LOBBY",
    dayNumber: 0,
    nightNumber: 0,
    phaseStartedAt: now,
    phaseEndsAt: null,
    players: state.players.map((p) => ({
      ...p,
      role: null,
      jokerGroup: null,
      isAlive: true,
      isReady: false,
      revealedRole: null,
    })),
    nightActions: emptyNightActions(),
    pendingHulgaichTarget: null,
    pendingDoctorTarget: null,
    votes: [],
    winner: null,
    lastNightResult: null,
    lastPoliceResult: null,
    lastVoteResult: null,
    roundSeed: state.roundSeed + 1,
  };
}

// ---------------------------------------------------------------------------
// Timeout / tick helpers — server-authoritative timing (never trust the client clock)
// ---------------------------------------------------------------------------

export function isPhaseExpired(state: RoomState, now: string): boolean {
  if (!state.phaseEndsAt) return false;
  return new Date(now).getTime() >= new Date(state.phaseEndsAt).getTime();
}

/**
 * Timeout fallback for a night group that failed to reach unanimous
 * consensus in time (spec #43 — the game must never get permanently stuck
 * because one phone is slow or disconnected). Resolves to whichever target
 * has plurality support among players who picked one; ties broken by rng;
 * if nobody picked anything, the group simply takes no action this night.
 */
export function forceResolveNightGroup(
  state: RoomState,
  group: NightGroupPhase,
  rng: () => number = Math.random
): string | null {
  const roster = state.nightActions[group];
  const counts = new Map<string, number>();
  for (const e of roster) {
    if (!e.targetPlayerId) continue;
    counts.set(e.targetPlayerId, (counts.get(e.targetPlayerId) ?? 0) + 1);
  }
  if (counts.size === 0) return null;
  const max = Math.max(...counts.values());
  const top = [...counts.entries()].filter(([, c]) => c === max).map(([id]) => id);
  return top[Math.floor(rng() * top.length)];
}

/**
 * If the current night group phase has reached unanimous consensus, resolve
 * it immediately and advance to the next phase. Called right after every
 * night-action submission so the game moves the instant everyone agrees,
 * instead of waiting for the timer. Returns the state unchanged if the
 * group hasn't reached consensus yet.
 */
export function tryAdvanceNightGroupOnConsensus(state: RoomState, now: string): RoomState {
  if (state.phase === "HULGAICH_PHASE" && checkGroupConsensus(state, "HULGAICH").resolved) {
    return startDoctorPhase(resolveHulgaichPhase(state), now);
  }
  if (state.phase === "DOCTOR_PHASE" && checkGroupConsensus(state, "DOCTOR").resolved) {
    return startPolicePhase(resolveDoctorPhase(state), now);
  }
  if (state.phase === "POLICE_PHASE" && checkGroupConsensus(state, "POLICE").resolved) {
    return resolveNight(resolvePolicePhase(state), now);
  }
  return state;
}

/**
 * The single server-authoritative "clock tick". Never trusts client timers —
 * only advances a phase once `phaseEndsAt` (a server timestamp) has passed.
 * Safe to call repeatedly/concurrently: it's a no-op unless the phase is
 * actually expired, and every branch is a pure function of the current state.
 */
export function tick(state: RoomState, now: string, rng: () => number = Math.random): RoomState {
  if (state.status === "GAME_OVER" || state.phase === "LOBBY") return state;
  if (!isPhaseExpired(state, now)) return state;

  switch (state.phase) {
    case "COUNTDOWN":
      return startGame(state, now, rng);
    case "ROLE_SETUP":
      return afterRoleReveal(state, now);
    case "JOKER_SETUP":
      return forceJokerSleepIfExpired(state, now);
    case "NIGHT_INTRO":
      return startHulgaichPhase(state, now);
    case "HULGAICH_PHASE": {
      const consensus = checkGroupConsensus(state, "HULGAICH");
      const target = consensus.resolved ? consensus.target : forceResolveNightGroup(state, "HULGAICH", rng);
      return startDoctorPhase({ ...state, pendingHulgaichTarget: target }, now);
    }
    case "DOCTOR_PHASE": {
      const consensus = checkGroupConsensus(state, "DOCTOR");
      const target = consensus.resolved ? consensus.target : forceResolveNightGroup(state, "DOCTOR", rng);
      return startPolicePhase({ ...state, pendingDoctorTarget: target }, now);
    }
    case "POLICE_PHASE": {
      const consensus = checkGroupConsensus(state, "POLICE");
      if (consensus.resolved) {
        return resolveNight(resolvePolicePhase(state), now);
      }
      const target = forceResolveNightGroup(state, "POLICE", rng);
      if (!target) return resolveNight(state, now);
      const targetPlayer = requirePlayer(state, target);
      return resolveNight(
        {
          ...state,
          lastPoliceResult: {
            nightNumber: state.nightNumber,
            targetPlayerId: target,
            isHulgaich: targetPlayer.role === "HULGAICH",
          },
        },
        now
      );
    }
    case "MORNING":
      return startDiscussion(state, now);
    case "DISCUSSION":
      return startVoting(state, now);
    case "VOTING":
      return resolveVotes(state, now);
    case "VOTE_RESULT":
      return startNight(state, now);
    default:
      return state;
  }
}
