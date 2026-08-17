import { NextResponse } from "next/server";
import { getAuthedUserId } from "@/lib/supabase/server";
import { removePlayer } from "@/lib/game/engine";
import { buildPublicView } from "@/lib/game/authorize";
import { errorResponse, nowIso } from "@/lib/game/http";
import {
  deletePlayerRow,
  findPlayerIdForUser,
  loadRoomStateByCode,
  persistRoomState,
} from "@/lib/game/repository";
import { publishRoomUpdate } from "@/lib/game/broadcast";

// POST /api/rooms/[code]/leave — "ӨРӨӨНӨӨС ГАРАХ" from the lobby, before the
// game has started. Actually removes the player (not just a client-side nav
// away), so the remaining players' player list / ready count update live.
// engine.ts's removePlayer refuses this once status is no longer LOBBY —
// mid-game, a player just stops participating instead (removing them would
// invalidate the role-distribution counts and win-condition math).
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await params;
    const userId = await getAuthedUserId(request);
    const now = nowIso();

    const loaded = await loadRoomStateByCode(code.toUpperCase(), now);
    if (!loaded) {
      return NextResponse.json({ error: "Өрөө олдсонгүй." }, { status: 404 });
    }
    const playerId = await findPlayerIdForUser(loaded.state.id, userId);
    if (!playerId) {
      // Already not in this room (e.g. double-click) — leaving is a no-op success.
      return NextResponse.json({ left: true });
    }

    const nextState = removePlayer(loaded.state, playerId);

    // Delete the row first: persistRoomState only UPDATEs rows for players
    // still present in nextState.players, so it would never remove this one.
    await deletePlayerRow(playerId);
    await persistRoomState(nextState);
    await publishRoomUpdate(nextState, now);

    return NextResponse.json({ left: true, public: buildPublicView(nextState, now) });
  } catch (err) {
    return errorResponse(err);
  }
}
