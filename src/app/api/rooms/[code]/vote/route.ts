import { allLivingPlayersVoted, resolveVotes, submitVote } from "@/lib/game/engine";
import { withRoomMutation } from "@/lib/game/http";
import { GameEngineError } from "@/lib/game/types";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = await request.json().catch(() => ({}));
  const targetPlayerId = typeof body.targetPlayerId === "string" ? body.targetPlayerId : undefined;

  return withRoomMutation(request, code, ({ state, playerId, now }) => {
    if (!targetPlayerId) throw new GameEngineError("TARGET_REQUIRED", "Хэн нэгнийг сонгоно уу.");
    let next = submitVote(state, playerId, targetPlayerId);
    if (allLivingPlayersVoted(next)) {
      next = resolveVotes(next, now);
    }
    return next;
  });
}
