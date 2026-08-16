import { describe, expect, it } from "vitest";
import { checkWinCondition } from "@/lib/game/winConditions";
import { resolveVotes, startVoting, submitVote } from "@/lib/game/engine";
import { makeInProgressRoom, makePlayerWithRole, NOW } from "./helpers";

describe("win conditions", () => {
  it("Town wins once every Хулгайч is dead", () => {
    const players = [
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("doc", "Ану", "DOCTOR"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
    ].map((p) => (p.id === "m1" ? { ...p, isAlive: false } : p));
    expect(checkWinCondition(players, "NIGHT", null)).toBe("TOWN");
  });

  it("Хулгайч win once they reach parity with the rest of the town", () => {
    const players = [
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("m2", "Билгүүн", "HULGAICH"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
    ];
    // 2 living Хулгайч >= 1 living non-Хулгайч
    expect(checkWinCondition(players, "NIGHT", null)).toBe("HULGAICH");
  });

  it("no winner yet while Хулгайч are outnumbered and still alive", () => {
    const players = [
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
      makePlayerWithRole("c2", "Сарнай", "CITIZEN"),
    ];
    expect(checkWinCondition(players, "NIGHT", null)).toBeNull();
  });

  it("Joker wins immediately when eliminated by daytime vote", () => {
    const players = [
      makePlayerWithRole("joker", "Сарнай", "JOKER", "SLEEP"),
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
      makePlayerWithRole("c2", "Дулмаа", "CITIZEN"),
    ].map((p) => (p.id === "joker" ? { ...p, isAlive: false } : p));
    expect(checkWinCondition(players, "VOTE", "joker")).toBe("JOKER");
  });

  it("Joker dying at NIGHT does NOT trigger the Joker win — falls through to normal rules", () => {
    const players = [
      makePlayerWithRole("joker", "Сарнай", "JOKER", "SLEEP"),
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
      makePlayerWithRole("c2", "Дулмаа", "CITIZEN"),
    ].map((p) => (p.id === "joker" ? { ...p, isAlive: false } : p));
    // Same player set, but cause=NIGHT this time -> must NOT be JOKER.
    const result = checkWinCondition(players, "NIGHT", "joker");
    expect(result).not.toBe("JOKER");
  });

  it("end-to-end: voting out the last living Хулгайч triggers Town win via resolveVotes", () => {
    const room = makeInProgressRoom([
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("doc", "Ану", "DOCTOR"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
      makePlayerWithRole("c2", "Дулмаа", "CITIZEN"),
    ]);
    let state = startVoting(room, NOW);
    state = submitVote(state, "doc", "m1");
    state = submitVote(state, "c1", "m1");
    state = submitVote(state, "c2", "m1");
    const resolved = resolveVotes(state, NOW);
    expect(resolved.winner).toBe("TOWN");
    expect(resolved.status).toBe("GAME_OVER");
    expect(resolved.phase).toBe("GAME_OVER");
  });
});
