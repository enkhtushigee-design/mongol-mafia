import "server-only";
import { getServiceSupabase } from "../supabase/server";
import { buildAllPrivateViews, buildPublicView } from "./authorize";
import type { RoomState } from "./types";

export function roomTopic(code: string): string {
  return `room:${code}`;
}
export function playerTopic(playerId: string): string {
  return `player:${playerId}`;
}

/**
 * Publishes the authoritative post-mutation state: the public view goes to
 * `room:{code}` (anyone in the room may receive it), and each player's own
 * authorized private view goes ONLY to their own `player:{id}` channel.
 * These are Realtime "private" broadcast channels — see supabase/schema.sql
 * for the RLS policies on realtime.messages that make cross-player reads
 * impossible even though every client uses the same public anon key.
 */
export async function publishRoomUpdate(state: RoomState, now: string): Promise<void> {
  const supabase = getServiceSupabase();
  const publicView = buildPublicView(state, now);

  const publicChannel = supabase.channel(roomTopic(state.code), { config: { private: true } });
  await publicChannel.send({ type: "broadcast", event: "state", payload: publicView });

  const privateViews = buildAllPrivateViews(state);
  await Promise.all(
    [...privateViews.entries()].map(([playerId, view]) => {
      const channel = supabase.channel(playerTopic(playerId), { config: { private: true } });
      return channel.send({ type: "broadcast", event: "state", payload: view });
    })
  );
}
