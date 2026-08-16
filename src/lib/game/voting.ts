import type { VoteEntry, VoteResult } from "./types";

/** Tallies votes and determines the eliminated player (or a tie). */
export function tallyVotes(votes: VoteEntry[], dayNumber: number): VoteResult {
  const tally: Record<string, number> = {};
  for (const v of votes) {
    tally[v.targetPlayerId] = (tally[v.targetPlayerId] ?? 0) + 1;
  }

  const entries = Object.entries(tally);
  if (entries.length === 0) {
    return { dayNumber, tally, eliminatedPlayerId: null, tie: false };
  }

  const maxVotes = Math.max(...entries.map(([, count]) => count));
  const topPlayers = entries.filter(([, count]) => count === maxVotes).map(([id]) => id);

  if (topPlayers.length > 1) {
    return { dayNumber, tally, eliminatedPlayerId: null, tie: true };
  }

  return { dayNumber, tally, eliminatedPlayerId: topPlayers[0], tie: false };
}
