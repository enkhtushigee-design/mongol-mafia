import type { EnginePlayer, Winner } from "./types";

/**
 * Checks win conditions. `cause` distinguishes a night-death check from a
 * daytime-vote-elimination check, because the Joker's win condition ONLY
 * triggers on daytime-vote elimination — dying at night never wins it for
 * the Joker, and just falls through to the normal Town/Хулгайч check.
 */
export function checkWinCondition(
  players: EnginePlayer[],
  cause: "NIGHT" | "VOTE",
  justEliminatedPlayerId: string | null
): Winner | null {
  if (cause === "VOTE" && justEliminatedPlayerId) {
    const eliminated = players.find((p) => p.id === justEliminatedPlayerId);
    if (eliminated?.role === "JOKER") {
      return "JOKER";
    }
  }

  const living = players.filter((p) => p.isAlive);
  const livingHulgaich = living.filter((p) => p.role === "HULGAICH").length;
  const livingNonHulgaich = living.length - livingHulgaich;

  if (livingHulgaich === 0) {
    return "TOWN";
  }
  if (livingHulgaich >= livingNonHulgaich) {
    return "HULGAICH";
  }
  return null;
}
