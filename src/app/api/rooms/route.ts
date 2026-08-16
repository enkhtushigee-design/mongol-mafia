import { NextResponse } from "next/server";
import { getAuthedUserId } from "@/lib/supabase/server";
import { addPlayer, assertCanJoinRoom } from "@/lib/game/engine";
import { buildPrivateView, buildPublicView } from "@/lib/game/authorize";
import { errorResponse, nowIso } from "@/lib/game/http";
import { createRoom, persistRoomState, touchHeartbeat, upsertPlayerForUser } from "@/lib/game/repository";
import { publishRoomUpdate } from "@/lib/game/broadcast";

// POST /api/rooms — "ТОГЛООМ ҮҮСГЭХ". The creator is just the first player;
// there is no host role or special permission for them.
export async function POST(request: Request) {
  try {
    const userId = await getAuthedUserId(request);
    const body = await request.json().catch(() => ({}));
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";

    const now = nowIso();
    let state = await createRoom(now);
    assertCanJoinRoom(state, displayName);

    const { id: playerId } = await upsertPlayerForUser(state.id, userId, displayName);
    await touchHeartbeat(playerId, now);

    state = addPlayer(state, {
      id: playerId,
      displayName,
      isAlive: true,
      isReady: false,
      connected: true,
      role: null,
      jokerGroup: null,
      revealedRole: null,
    });

    await persistRoomState(state);
    await publishRoomUpdate(state, now);

    return NextResponse.json({
      code: state.code,
      you: playerId,
      public: buildPublicView(state, now),
      private: buildPrivateView(state, playerId),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
