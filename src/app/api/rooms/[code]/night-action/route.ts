import { confirmNightAction, submitNightTarget, tryAdvanceNightGroupOnConsensus } from "@/lib/game/engine";
import { withRoomMutation } from "@/lib/game/http";
import { GameEngineError, type NightGroupPhase } from "@/lib/game/types";

const VALID_GROUPS: NightGroupPhase[] = ["HULGAICH", "DOCTOR", "POLICE"];

// POST /api/rooms/[code]/night-action
// body: { group: "HULGAICH"|"DOCTOR"|"POLICE", action: "select"|"confirm", targetPlayerId? }
// Server re-validates awake-group membership, phase, target validity, and
// self-target rules from scratch on every call — never trusts the client.
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = await request.json().catch(() => ({}));
  const group = body.group as NightGroupPhase;
  const action = body.action as "select" | "confirm";
  const targetPlayerId = typeof body.targetPlayerId === "string" ? body.targetPlayerId : undefined;

  return withRoomMutation(request, code, ({ state, playerId, now }) => {
    if (!VALID_GROUPS.includes(group)) {
      throw new GameEngineError("INVALID_GROUP", "Буруу хүсэлт.");
    }
    let next = state;
    if (action === "select") {
      if (!targetPlayerId) throw new GameEngineError("TARGET_REQUIRED", "Хэн нэгнийг сонгоно уу.");
      next = submitNightTarget(next, group, playerId, targetPlayerId);
    } else if (action === "confirm") {
      next = confirmNightAction(next, group, playerId);
    } else {
      throw new GameEngineError("INVALID_ACTION", "Буруу хүсэлт.");
    }
    // If this action just completed unanimous consensus, advance immediately
    // instead of waiting for the next timer tick.
    return tryAdvanceNightGroupOnConsensus(next, now);
  });
}
