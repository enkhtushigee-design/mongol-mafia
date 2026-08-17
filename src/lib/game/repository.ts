import "server-only";
import { getServiceSupabase } from "../supabase/server";
import { createInitialRoomState } from "./engine";
import { emptyNightActions, type EnginePlayer, type NightGroupPhase, type RoomState } from "./types";

const CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

function randomRoomCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

/** Creates a brand-new room with a unique 6-character code. Retries on the rare collision. */
export async function createRoom(now: string): Promise<RoomState> {
  const supabase = getServiceSupabase();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = randomRoomCode();
    const { data, error } = await supabase
      .from("rooms")
      .insert({ code, phase_started_at: now })
      .select("id")
      .maybeSingle<{ id: string }>();
    if (!error && data) {
      return createInitialRoomState(data.id, code, now);
    }
    // 23505 = unique_violation (code collision) -> retry with a new code.
    if (error && error.code !== "23505") {
      throw new Error(error.message);
    }
  }
  throw new Error("Өрөөний код үүсгэхэд алдаа гарлаа. Дахин оролдоно уу.");
}

/** Inserts a new players row (or returns the existing one for this room+user, for reconnect). */
export async function upsertPlayerForUser(
  roomId: string,
  userId: string,
  displayName: string
): Promise<{ id: string; displayName: string; alreadyExisted: boolean }> {
  const supabase = getServiceSupabase();
  const { data: existing } = await supabase
    .from("players")
    .select("id, display_name")
    .eq("room_id", roomId)
    .eq("user_id", userId)
    .maybeSingle<{ id: string; display_name: string }>();
  if (existing) {
    return { id: existing.id, displayName: existing.display_name, alreadyExisted: true };
  }
  const { data, error } = await supabase
    .from("players")
    .insert({ room_id: roomId, user_id: userId, display_name: displayName })
    .select("id, display_name")
    .single<{ id: string; display_name: string }>();
  if (error) throw new Error(error.message);
  return { id: data.id, displayName: data.display_name, alreadyExisted: false };
}

/**
 * Hard-deletes a player row (used only for the pre-game "leave room" flow —
 * see engine.ts's removePlayer, which already refuses this once status is
 * no longer LOBBY). ON DELETE CASCADE on player_roles/night_actions/votes
 * in schema.sql cleans up anything else keyed to this player automatically.
 */
export async function deletePlayerRow(playerId: string): Promise<void> {
  const supabase = getServiceSupabase();
  const { error } = await supabase.from("players").delete().eq("id", playerId);
  if (error) throw new Error(error.message);
}

export async function findPlayerIdForUser(roomId: string, userId: string): Promise<string | null> {
  const supabase = getServiceSupabase();
  const { data } = await supabase
    .from("players")
    .select("id")
    .eq("room_id", roomId)
    .eq("user_id", userId)
    .maybeSingle<{ id: string }>();
  return data?.id ?? null;
}


interface RoomRow {
  id: string;
  code: string;
  status: RoomState["status"];
  phase: RoomState["phase"];
  day_number: number;
  night_number: number;
  phase_started_at: string;
  phase_ends_at: string | null;
  settings: RoomState["settings"];
  winner: RoomState["winner"] | null;
  round_seed: number;
  pending_hulgaich_target: string | null;
  pending_doctor_target: string | null;
  last_night_result: RoomState["lastNightResult"];
  last_police_result: RoomState["lastPoliceResult"];
  last_vote_result: RoomState["lastVoteResult"];
}

interface PlayerRow {
  id: string;
  room_id: string;
  user_id: string;
  display_name: string;
  is_alive: boolean;
  is_ready: boolean;
  last_heartbeat_at: string;
  revealed_role: EnginePlayer["revealedRole"];
}

/** A player is considered "connected" if we've heard from them (via the tick
 *  poll or any mutating action) within this window. See schema.sql comment. */
export const HEARTBEAT_TIMEOUT_SECONDS = 12;

function isRecentlyConnected(lastHeartbeatAt: string, now: string): boolean {
  return new Date(now).getTime() - new Date(lastHeartbeatAt).getTime() < HEARTBEAT_TIMEOUT_SECONDS * 1000;
}

export async function touchHeartbeat(playerId: string, now: string): Promise<void> {
  const supabase = getServiceSupabase();
  await supabase.from("players").update({ last_heartbeat_at: now }).eq("id", playerId);
}

/** Fetches a room by its join code and assembles it into a pure RoomState (or null if not found). */
export async function loadRoomStateByCode(
  code: string,
  now: string
): Promise<{ state: RoomState; playersByUser: Map<string, string> } | null> {
  const supabase = getServiceSupabase();

  const { data: room, error: roomErr } = await supabase
    .from("rooms")
    .select("*")
    .eq("code", code)
    .maybeSingle<RoomRow>();
  if (roomErr) throw new Error(roomErr.message);
  if (!room) return null;

  return loadRoomStateById(room.id, now, room);
}

export async function loadRoomStateById(
  roomId: string,
  now: string,
  preloadedRoom?: RoomRow
): Promise<{ state: RoomState; playersByUser: Map<string, string> } | null> {
  const supabase = getServiceSupabase();

  const room =
    preloadedRoom ??
    (await supabase.from("rooms").select("*").eq("id", roomId).maybeSingle<RoomRow>()).data;
  if (!room) return null;

  const [{ data: players, error: playersErr }, { data: roles, error: rolesErr }] = await Promise.all([
    supabase.from("players").select("*").eq("room_id", roomId).order("joined_at", { ascending: true }),
    supabase.from("player_roles").select("*").eq("room_id", roomId),
  ]);
  if (playersErr) throw new Error(playersErr.message);
  if (rolesErr) throw new Error(rolesErr.message);

  const roleByPlayer = new Map<string, { role: EnginePlayer["role"]; joker_group: EnginePlayer["jokerGroup"] }>();
  for (const r of roles ?? []) {
    roleByPlayer.set(r.player_id, { role: r.role, joker_group: r.joker_group });
  }

  const enginePlayers: EnginePlayer[] = (players as PlayerRow[]).map((p) => ({
    id: p.id,
    displayName: p.display_name,
    isAlive: p.is_alive,
    isReady: p.is_ready,
    connected: isRecentlyConnected(p.last_heartbeat_at, now),
    role: roleByPlayer.get(p.id)?.role ?? null,
    jokerGroup: roleByPlayer.get(p.id)?.joker_group ?? null,
    revealedRole: p.revealed_role,
  }));

  const playersByUser = new Map<string, string>();
  for (const p of players as PlayerRow[]) playersByUser.set(p.user_id, p.id);

  const nightActions = emptyNightActions();
  if (room.night_number > 0 && room.status === "IN_PROGRESS") {
    const { data: actions, error: actionsErr } = await supabase
      .from("night_actions")
      .select("*")
      .eq("room_id", roomId)
      .eq("night_number", room.night_number);
    if (actionsErr) throw new Error(actionsErr.message);
    for (const a of actions ?? []) {
      const group = a.phase as NightGroupPhase;
      nightActions[group].push({
        playerId: a.player_id,
        targetPlayerId: a.target_player_id,
        confirmed: a.confirmed,
      });
    }
  }

  let votes: RoomState["votes"] = [];
  if (room.day_number > 0) {
    const { data: voteRows, error: votesErr } = await supabase
      .from("votes")
      .select("*")
      .eq("room_id", roomId)
      .eq("day_number", room.day_number);
    if (votesErr) throw new Error(votesErr.message);
    votes = (voteRows ?? []).map((v) => ({ voterId: v.voter_id, targetPlayerId: v.target_player_id }));
  }

  const state: RoomState = {
    id: room.id,
    code: room.code,
    status: room.status,
    phase: room.phase,
    dayNumber: room.day_number,
    nightNumber: room.night_number,
    phaseStartedAt: room.phase_started_at,
    phaseEndsAt: room.phase_ends_at,
    settings: {
      discussionSeconds: room.settings.discussionSeconds,
      nightActionSeconds: room.settings.nightActionSeconds,
      votingSeconds: room.settings.votingSeconds,
      doctorCanSelfProtect: room.settings.doctorCanSelfProtect,
      jokerEnabled: room.settings.jokerEnabled,
    },
    players: enginePlayers,
    nightActions,
    pendingHulgaichTarget: room.pending_hulgaich_target,
    pendingDoctorTarget: room.pending_doctor_target,
    votes,
    winner: room.winner,
    lastNightResult: room.last_night_result,
    lastPoliceResult: room.last_police_result,
    lastVoteResult: room.last_vote_result,
    roundSeed: room.round_seed,
  };

  return { state, playersByUser };
}

/** Full-sync persistence: writes every part of the state back to Postgres. */
export async function persistRoomState(state: RoomState): Promise<void> {
  const supabase = getServiceSupabase();

  const { error: roomErr } = await supabase
    .from("rooms")
    .update({
      status: state.status,
      phase: state.phase,
      day_number: state.dayNumber,
      night_number: state.nightNumber,
      phase_started_at: state.phaseStartedAt,
      phase_ends_at: state.phaseEndsAt,
      settings: state.settings,
      winner: state.winner,
      round_seed: state.roundSeed,
      pending_hulgaich_target: state.pendingHulgaichTarget,
      pending_doctor_target: state.pendingDoctorTarget,
      last_night_result: state.lastNightResult,
      last_police_result: state.lastPoliceResult,
      last_vote_result: state.lastVoteResult,
    })
    .eq("id", state.id);
  if (roomErr) throw new Error(roomErr.message);

  // Plain per-row UPDATE, not .upsert(): every player row here is guaranteed
  // to already exist (rows are only ever created by upsertPlayerForUser, in
  // the join/create routes, before addPlayer() puts them into RoomState).
  // .upsert() compiles to `INSERT ... ON CONFLICT (id) DO UPDATE`, and
  // Postgres validates NOT NULL constraints (room_id, user_id, display_name)
  // on the proposed INSERT row *before* it even checks for a conflict — so
  // an upsert that only supplies the mutable columns fails every time, even
  // though the conflicting row already has those columns filled in. A plain
  // UPDATE only ever touches the columns we name, so it can't hit that.
  if (state.players.length > 0) {
    const results = await Promise.all(
      state.players.map((p) =>
        supabase
          .from("players")
          .update({ is_alive: p.isAlive, is_ready: p.isReady, revealed_role: p.revealedRole })
          .eq("id", p.id)
      )
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
  }

  // Roles: full delete + reinsert for this room keeps this dead simple and correct
  // across both initial assignment and "play again" resets.
  const { error: delRolesErr } = await supabase.from("player_roles").delete().eq("room_id", state.id);
  if (delRolesErr) throw new Error(delRolesErr.message);
  const roleRows = state.players
    .filter((p) => p.role)
    .map((p) => ({ player_id: p.id, room_id: state.id, role: p.role, joker_group: p.jokerGroup }));
  if (roleRows.length > 0) {
    const { error: insRolesErr } = await supabase.from("player_roles").insert(roleRows);
    if (insRolesErr) throw new Error(insRolesErr.message);
  }

  // Night actions: replace this night's rows entirely with the current in-memory state.
  if (state.nightNumber > 0) {
    const { error: delActionsErr } = await supabase
      .from("night_actions")
      .delete()
      .eq("room_id", state.id)
      .eq("night_number", state.nightNumber);
    if (delActionsErr) throw new Error(delActionsErr.message);

    const actionRows = (Object.entries(state.nightActions) as [NightGroupPhase, typeof state.nightActions.HULGAICH][]).flatMap(
      ([group, roster]) =>
        roster.map((e) => ({
          room_id: state.id,
          night_number: state.nightNumber,
          phase: group,
          player_id: e.playerId,
          target_player_id: e.targetPlayerId,
          confirmed: e.confirmed,
        }))
    );
    if (actionRows.length > 0) {
      const { error: insActionsErr } = await supabase.from("night_actions").insert(actionRows);
      if (insActionsErr) throw new Error(insActionsErr.message);
    }
  }

  // Votes: replace today's rows entirely with the current in-memory state.
  if (state.dayNumber > 0) {
    const { error: delVotesErr } = await supabase
      .from("votes")
      .delete()
      .eq("room_id", state.id)
      .eq("day_number", state.dayNumber);
    if (delVotesErr) throw new Error(delVotesErr.message);

    if (state.votes.length > 0) {
      const { error: insVotesErr } = await supabase.from("votes").insert(
        state.votes.map((v) => ({
          room_id: state.id,
          day_number: state.dayNumber,
          voter_id: v.voterId,
          target_player_id: v.targetPlayerId,
        }))
      );
      if (insVotesErr) throw new Error(insVotesErr.message);
    }
  }
}

export async function logGameEvent(
  roomId: string,
  eventType: string,
  payload: Record<string, unknown>,
  visibility: "public" | "private" = "public",
  visibleToPlayer: string | null = null
): Promise<void> {
  const supabase = getServiceSupabase();
  await supabase.from("game_events").insert({
    room_id: roomId,
    event_type: eventType,
    payload,
    visibility,
    visible_to_player: visibleToPlayer,
  });
}
