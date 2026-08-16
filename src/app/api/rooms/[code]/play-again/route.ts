import { resetGame } from "@/lib/game/engine";
import { withRoomMutation } from "@/lib/game/http";
import { GameEngineError } from "@/lib/game/types";

// POST /api/rooms/[code]/play-again — "ДАХИН ТОГЛОХ". Any player may trigger
// this (there's no host), but only once the previous game has actually
// ended — same room, same players, everyone has to press ready again.
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return withRoomMutation(request, code, ({ state, now }) => {
    if (state.status !== "GAME_OVER") {
      throw new GameEngineError("GAME_NOT_OVER", "Тоглоом дуусаагүй байна.");
    }
    return resetGame(state, now);
  });
}
