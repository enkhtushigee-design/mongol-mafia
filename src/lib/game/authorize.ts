// Computes exactly what a given client is authorized to see. This is the ONLY
// place private information is assembled — API routes and the realtime
// broadcaster call these functions and send the result; they never forward
// raw DB rows to a client. This is what satisfies spec #37/#38: "never send
// everything and hide it with CSS" — unauthorized data is simply never
// serialized for a given recipient.

import { isPlayerInAwakeGroup } from "./awakeGroup";
import { ROLE_LABELS } from "./constants";
import type {
  EnginePlayer,
  JokerGroup,
  NightActionEntry,
  NightGroupPhase,
  NightResult,
  PoliceResult,
  Role,
  RoomState,
  VoteResult,
} from "./types";

export interface PublicPlayerView {
  id: string;
  displayName: string;
  isAlive: boolean;
  isReady: boolean;
  connected: boolean;
  revealedRole: Role | null;
  /** Only populated once the game has ended (public role reveal). */
  finalRole: Role | null;
}

export interface PublicRoomView {
  code: string;
  status: RoomState["status"];
  phase: RoomState["phase"];
  dayNumber: number;
  nightNumber: number;
  phaseStartedAt: string;
  phaseEndsAt: string | null;
  serverNow: string;
  players: PublicPlayerView[];
  winner: RoomState["winner"];
  lastNightResult: NightResult | null;
  lastVoteResult: VoteResult | null;
  settings: RoomState["settings"];
  roundSeed: number;
}

export function buildPublicView(state: RoomState, now: string): PublicRoomView {
  const gameOver = state.phase === "GAME_OVER";
  return {
    code: state.code,
    status: state.status,
    phase: state.phase,
    dayNumber: state.dayNumber,
    nightNumber: state.nightNumber,
    phaseStartedAt: state.phaseStartedAt,
    phaseEndsAt: state.phaseEndsAt,
    serverNow: now,
    winner: state.winner,
    lastNightResult: state.lastNightResult,
    lastVoteResult: state.lastVoteResult,
    settings: state.settings,
    roundSeed: state.roundSeed,
    players: state.players.map((p) => ({
      id: p.id,
      displayName: p.displayName,
      isAlive: p.isAlive,
      isReady: p.isReady,
      connected: p.connected,
      revealedRole: p.revealedRole,
      finalRole: gameOver ? p.role : null,
    })),
  };
}

export interface AwakeGroupMemberView {
  playerId: string;
  displayName: string;
  isJoker: boolean;
  targetPlayerId: string | null;
  confirmed: boolean;
}

export interface PrivateRoomView {
  playerId: string;
  role: Role | null;
  roleLabel: string | null;
  jokerGroup: JokerGroup | null;
  isAlive: boolean;
  /** Set only while this player is the awake group for the active night phase. */
  awakeGroup: {
    phase: NightGroupPhase;
    members: AwakeGroupMemberView[];
    myTarget: string | null;
    myConfirmed: boolean;
    consensusReached: boolean;
    conflict: boolean;
  } | null;
  /** Only visible to the police group, only for the night it happened. */
  policeResult: PoliceResult | null;
  /** Whether this player has already voted this day (never who they voted for, to themself is fine). */
  myVoteTargetId: string | null;
  showJokerSetupPrompt: boolean;
}

const PHASE_TO_GROUP: Partial<Record<RoomState["phase"], NightGroupPhase>> = {
  HULGAICH_PHASE: "HULGAICH",
  DOCTOR_PHASE: "DOCTOR",
  POLICE_PHASE: "POLICE",
};

export function buildPrivateView(state: RoomState, playerId: string): PrivateRoomView | null {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return null;

  const activeGroup = PHASE_TO_GROUP[state.phase];
  let awakeGroup: PrivateRoomView["awakeGroup"] = null;

  if (activeGroup && isPlayerInAwakeGroup(player, activeGroup)) {
    const roster: NightActionEntry[] = state.nightActions[activeGroup];
    const mine = roster.find((e) => e.playerId === playerId);
    const targets = new Set(roster.filter((e) => e.confirmed).map((e) => e.targetPlayerId));
    awakeGroup = {
      phase: activeGroup,
      members: roster.map((e) => {
        const member = state.players.find((p) => p.id === e.playerId);
        return {
          playerId: e.playerId,
          displayName: member?.displayName ?? "?",
          isJoker: member?.role === "JOKER",
          targetPlayerId: e.targetPlayerId,
          confirmed: e.confirmed,
        };
      }),
      myTarget: mine?.targetPlayerId ?? null,
      myConfirmed: mine?.confirmed ?? false,
      consensusReached: roster.length > 0 && roster.every((e) => e.confirmed) && targets.size === 1,
      conflict: targets.size > 1,
    };
  }

  // The investigation result is only shown to the police group, and only for
  // the remainder of the night it happened (cleared again on startNight).
  const resultVisiblePhase = state.phase === "POLICE_PHASE" || state.phase === "MORNING";
  const policeResult =
    resultVisiblePhase && isPlayerInAwakeGroup(player, "POLICE") && state.lastPoliceResult
      ? state.lastPoliceResult
      : null;

  const myVote = state.votes.find((v) => v.voterId === playerId);

  return {
    playerId,
    role: player.role,
    roleLabel: player.role ? ROLE_LABELS[player.role] : null,
    jokerGroup: player.jokerGroup,
    isAlive: player.isAlive,
    awakeGroup,
    policeResult,
    myVoteTargetId: myVote?.targetPlayerId ?? null,
    showJokerSetupPrompt: state.phase === "JOKER_SETUP" && player.role === "JOKER",
  };
}

export function buildAllPrivateViews(
  state: RoomState
): Map<string, PrivateRoomView> {
  const map = new Map<string, PrivateRoomView>();
  for (const p of state.players) {
    const view = buildPrivateView(state, p.id);
    if (view) map.set(p.id, view);
  }
  return map;
}

export function playerOwnedBy(players: EnginePlayer[], playerId: string): EnginePlayer | undefined {
  return players.find((p) => p.id === playerId);
}
