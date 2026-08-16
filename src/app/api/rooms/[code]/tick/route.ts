import { isPhaseExpired, tick } from "@/lib/game/engine";
import { withRoomMutation } from "@/lib/game/http";

// POST /api/rooms/[code]/tick — the server-authoritative clock. Every
// connected client polls this every few seconds while a timed phase is
// active. It is a pure no-op unless `phase_ends_at` (a server timestamp) has
// actually passed, so it's safe to call from many phones concurrently. This
// poll also doubles as each player's connectivity heartbeat (see
// src/lib/game/repository.ts touchHeartbeat).
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return withRoomMutation(request, code, ({ state, now }) => {
    let next = state;
    // Loop in case a slow/absent poller lets several short display-only
    // phases (NIGHT_INTRO, MORNING, ...) expire back-to-back.
    let guard = 0;
    while (isPhaseExpired(next, now) && guard < 10) {
      const advanced = tick(next, now);
      if (advanced === next) break;
      next = advanced;
      guard++;
    }
    return next;
  });
}
