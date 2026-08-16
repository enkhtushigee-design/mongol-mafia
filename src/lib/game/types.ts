// Core game types shared by the pure engine (src/lib/game/engine.ts and friends),
// the DB repository layer (src/lib/game/repository.ts), and API routes.
// These types intentionally do NOT depend on Supabase — the engine is pure
// TypeScript so it can be unit tested without a database.

export type Role = "HULGAICH" | "POLICE" | "DOCTOR" | "CITIZEN" | "JOKER";

export type JokerGroup = "HULGAICH" | "DOCTOR" | "POLICE" | "SLEEP";

export type RoomStatus = "LOBBY" | "IN_PROGRESS" | "GAME_OVER";

export type Phase =
  | "LOBBY"
  | "COUNTDOWN"
  | "ROLE_SETUP"
  | "JOKER_SETUP"
  | "NIGHT_INTRO"
  | "HULGAICH_PHASE"
  | "DOCTOR_PHASE"
  | "POLICE_PHASE"
  | "MORNING"
  | "DISCUSSION"
  | "VOTING"
  | "VOTE_RESULT"
  | "GAME_OVER";

export type NightGroupPhase = "HULGAICH" | "DOCTOR" | "POLICE";

export type Winner = "TOWN" | "HULGAICH" | "JOKER";

export interface RoomSettings {
  discussionSeconds: number;
  nightActionSeconds: number;
  votingSeconds: number;
  doctorCanSelfProtect: boolean;
  jokerEnabled: boolean;
}

export const DEFAULT_SETTINGS: RoomSettings = {
  discussionSeconds: 180,
  nightActionSeconds: 90,
  votingSeconds: 60,
  doctorCanSelfProtect: true,
  jokerEnabled: true,
};

export interface EnginePlayer {
  id: string;
  displayName: string;
  isAlive: boolean;
  isReady: boolean;
  connected: boolean;
  role: Role | null;
  jokerGroup: JokerGroup | null;
  revealedRole: Role | null;
}

export interface NightActionEntry {
  playerId: string;
  targetPlayerId: string | null;
  confirmed: boolean;
}

export interface VoteEntry {
  voterId: string;
  targetPlayerId: string;
}

export interface NightResult {
  nightNumber: number;
  killedPlayerId: string | null;
  killedRole: Role | null;
}

export interface PoliceResult {
  nightNumber: number;
  targetPlayerId: string;
  isHulgaich: boolean;
}

export interface VoteResult {
  dayNumber: number;
  tally: Record<string, number>;
  eliminatedPlayerId: string | null;
  tie: boolean;
}

export interface RoomState {
  id: string;
  code: string;
  status: RoomStatus;
  phase: Phase;
  dayNumber: number;
  nightNumber: number;
  phaseStartedAt: string; // ISO timestamp
  phaseEndsAt: string | null; // ISO timestamp, null = no timeout (waiting on consensus)
  settings: RoomSettings;
  players: EnginePlayer[];
  nightActions: Record<NightGroupPhase, NightActionEntry[]>;
  pendingHulgaichTarget: string | null;
  pendingDoctorTarget: string | null;
  votes: VoteEntry[];
  winner: Winner | null;
  lastNightResult: NightResult | null;
  lastPoliceResult: PoliceResult | null;
  lastVoteResult: VoteResult | null;
  roundSeed: number;
}

export function emptyNightActions(): Record<NightGroupPhase, NightActionEntry[]> {
  return { HULGAICH: [], DOCTOR: [], POLICE: [] };
}

export class GameEngineError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "GameEngineError";
  }
}
