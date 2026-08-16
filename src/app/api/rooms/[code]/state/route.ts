import { NextResponse } from "next/server";
import { getAuthedUserId } from "@/lib/supabase/server";
import { buildPrivateView, buildPublicView } from "@/lib/game/authorize";
import { errorResponse, nowIso } from "@/lib/game/http";
import { findPlayerIdForUser, loadRoomStateByCode, touchHeartbeat } from "@/lib/game/repository";

// GET /api/rooms/[code]/state — read-only snapshot for initial page load and
// reconnect. Does not mutate or broadcast; the tick/action routes do that.
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await params;
    const userId = await getAuthedUserId(request);
    const now = nowIso();
    const loaded = await loadRoomStateByCode(code.toUpperCase(), now);
    if (!loaded) {
      return NextResponse.json({ error: "Ийм өрөө олдсонгүй." }, { status: 404 });
    }
    const playerId = await findPlayerIdForUser(loaded.state.id, userId);
    if (!playerId) {
      return NextResponse.json({ error: "Та энэ өрөөнд оролцоогүй байна." }, { status: 403 });
    }
    await touchHeartbeat(playerId, now);

    return NextResponse.json({
      you: playerId,
      public: buildPublicView(loaded.state, now),
      private: buildPrivateView(loaded.state, playerId),
    });
  } catch (err) {
    return errorResponse(err);
  }
}
