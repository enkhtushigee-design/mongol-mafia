import "server-only";
import { NextResponse } from "next/server";
import { getAuthedUserId } from "../supabase/server";
import { buildPrivateView, buildPublicView } from "./authorize";
import { publishRoomUpdate } from "./broadcast";
import { GameEngineError } from "./types";
import {
  findPlayerIdForUser,
  loadRoomStateByCode,
  persistRoomState,
  touchHeartbeat,
} from "./repository";
import type { RoomState } from "./types";

export function nowIso(): string {
  return new Date().toISOString();
}

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof GameEngineError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: 400 });
  }
  if (err instanceof Response) {
    return NextResponse.json({ error: "Нэвтрэлт шаардлагатай." }, { status: err.status });
  }
  console.error(err);
  return NextResponse.json({ error: "Серверийн алдаа гарлаа. Дахин оролдоно уу." }, { status: 500 });
}

interface RoomContext {
  state: RoomState;
  userId: string;
  playerId: string;
  now: string;
}

/**
 * Shared plumbing for every mutating room route: verifies the caller's
 * Supabase session, loads the room by its code, resolves the caller's own
 * player id (never trusts a client-supplied playerId), and touches their
 * heartbeat. `mutate` receives the loaded state and must return the new
 * state; this helper persists it and publishes the authorized realtime
 * payloads, then responds with the caller's own public+private view.
 */
export async function withRoomMutation(
  request: Request,
  code: string,
  mutate: (ctx: RoomContext) => Promise<RoomState> | RoomState
): Promise<NextResponse> {
  try {
    const userId = await getAuthedUserId(request);
    const now = nowIso();
    const loaded = await loadRoomStateByCode(code.toUpperCase(), now);
    if (!loaded) {
      return NextResponse.json({ error: "Өрөө олдсонгүй." }, { status: 404 });
    }
    const playerId = await findPlayerIdForUser(loaded.state.id, userId);
    if (!playerId) {
      return NextResponse.json({ error: "Та энэ өрөөнд оролцоогүй байна." }, { status: 403 });
    }

    await touchHeartbeat(playerId, now);

    const nextState = await mutate({ state: loaded.state, userId, playerId, now });

    await persistRoomState(nextState);
    await publishRoomUpdate(nextState, now);

    return NextResponse.json({
      public: buildPublicView(nextState, now),
      private: buildPrivateView(nextState, playerId),
      you: playerId,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
