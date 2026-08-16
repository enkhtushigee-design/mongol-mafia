import { NextResponse } from "next/server";
import { getAuthedUserId } from "@/lib/supabase/server";
import { addPlayer, assertCanJoinRoom } from "@/lib/game/engine";
import { buildPrivateView, buildPublicView } from "@/lib/game/authorize";
import { errorResponse, nowIso } from "@/lib/game/http";
import { loadRoomStateByCode, persistRoomState, touchHeartbeat, upsertPlayerForUser } from "@/lib/game/repository";
import { publishRoomUpdate } from "@/lib/game/broadcast";

// POST /api/rooms/[code]/join — "ТОГЛООМД НЭГДЭХ". Also doubles as the
// reconnect path: if this browser's anonymous auth.uid() already has a
// players row in this room, we return that SAME identity instead of
// creating a duplicate — this is what makes reconnect work, and what makes
// it impossible to accidentally join twice from the same phone.
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await params;
    const userId = await getAuthedUserId(request);
    const body = await request.json().catch(() => ({}));
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";

    const now = nowIso();
    const loaded = await loadRoomStateByCode(code.toUpperCase(), now);
    if (!loaded) {
      return NextResponse.json({ error: "Ийм өрөө олдсонгүй." }, { status: 404 });
    }
    let state = loaded.state;

    const { id: playerId, displayName: finalName, alreadyExisted } = await upsertPlayerForUser(
      state.id,
      userId,
      displayName
    );
    await touchHeartbeat(playerId, now);

    if (!alreadyExisted) {
      assertCanJoinRoom(state, displayName);
      state = addPlayer(state, {
        id: playerId,
        displayName: finalName,
        isAlive: true,
        isReady: false,
        connected: true,
        role: null,
        jokerGroup: null,
        revealedRole: null,
      });
      await persistRoomState(state);
    }

    await publishRoomUpdate(state, now);

    return NextResponse.json({
      code: state.code,
      you: playerId,
      reconnected: alreadyExisted,
      public: buildPublicView(state, now),
      private: buildPrivateView(state, playerId),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
