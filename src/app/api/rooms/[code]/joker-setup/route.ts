import { setupJoker } from "@/lib/game/engine";
import { withRoomMutation } from "@/lib/game/http";
import { GameEngineError, type JokerGroup } from "@/lib/game/types";

const VALID: JokerGroup[] = ["HULGAICH", "DOCTOR", "POLICE", "SLEEP"];

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = await request.json().catch(() => ({}));
  const jokerGroup = body.jokerGroup as JokerGroup;

  return withRoomMutation(request, code, ({ state, playerId, now }) => {
    if (!VALID.includes(jokerGroup)) {
      throw new GameEngineError("INVALID_JOKER_GROUP", "Буруу сонголт.");
    }
    return setupJoker(state, playerId, jokerGroup, now);
  });
}
