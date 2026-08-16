import { setPlayerReady, isReadyToStart, startCountdown } from "@/lib/game/engine";
import { withRoomMutation } from "@/lib/game/http";

export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const body = await request.json().catch(() => ({}));
  const ready = Boolean(body.ready);

  return withRoomMutation(request, code, ({ state, playerId, now }) => {
    let next = setPlayerReady(state, playerId, ready);
    if (isReadyToStart(next)) {
      next = startCountdown(next, now);
    } else if (next.phase === "COUNTDOWN") {
      // Someone un-readied mid-countdown — fall back to the lobby instead of
      // starting a game that no longer has everyone's consent.
      next = { ...next, phase: "LOBBY", phaseEndsAt: null };
    }
    return next;
  });
}
