import { describe, expect, it } from "vitest";
import {
  confirmNightAction,
  isReadyToStart,
  resetGame,
  setPlayerConnected,
  startHulgaichPhase,
  startNight,
  submitNightTarget,
} from "@/lib/game/engine";
import { GameEngineError } from "@/lib/game/types";
import { makeInProgressRoom, makePlayerWithRole, makeRoomWithPlayers, NOW } from "./helpers";

describe("reconnect", () => {
  it("preserves player identity, role, and alive state across a connect/disconnect cycle", () => {
    let state = makeInProgressRoom([
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
    ]);
    state = setPlayerConnected(state, "m1", false);
    const disconnected = state.players.find((p) => p.id === "m1")!;
    expect(disconnected.connected).toBe(false);
    expect(disconnected.role).toBe("HULGAICH"); // role preserved while offline

    state = setPlayerConnected(state, "m1", true);
    const reconnected = state.players.find((p) => p.id === "m1")!;
    expect(reconnected.connected).toBe(true);
    expect(reconnected.role).toBe("HULGAICH");
    expect(reconnected.id).toBe("m1"); // same identity, not a new player row
  });
});

describe("dead players cannot act", () => {
  it("a dead Хулгайч cannot submit a night action even though the group is awake", () => {
    let state = makeInProgressRoom([
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("m2", "Билгүүн", "HULGAICH"),
      makePlayerWithRole("doc", "Ану", "DOCTOR"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
      makePlayerWithRole("c2", "Сарнай", "CITIZEN"),
    ]);
    state = { ...state, players: state.players.map((p) => (p.id === "m1" ? { ...p, isAlive: false } : p)) };
    state = startHulgaichPhase(startNight(state, NOW), NOW);
    // m1 is dead -> never added to the awake roster in the first place.
    expect(state.nightActions.HULGAICH.some((e) => e.playerId === "m1")).toBe(false);
    expect(() => submitNightTarget(state, "HULGAICH", "m1", "c1")).toThrow(GameEngineError);
  });
});

describe("duplicate action prevention", () => {
  it("submitting the same night action twice does not create duplicate roster entries", () => {
    let state = makeInProgressRoom([
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("doc", "Ану", "DOCTOR"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
      makePlayerWithRole("c2", "Сарнай", "CITIZEN"),
    ]);
    state = startHulgaichPhase(startNight(state, NOW), NOW);
    state = submitNightTarget(state, "HULGAICH", "m1", "c1");
    state = submitNightTarget(state, "HULGAICH", "m1", "c2");
    state = confirmNightAction(state, "HULGAICH", "m1");
    expect(state.nightActions.HULGAICH).toHaveLength(1);
    expect(state.nightActions.HULGAICH[0].targetPlayerId).toBe("c2");
  });
});

describe("play again reset", () => {
  it("keeps the same room and players but clears roles, alive status, ready, and round data", () => {
    let state = makeInProgressRoom([
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
    ]);
    state = { ...state, status: "GAME_OVER", phase: "GAME_OVER", winner: "TOWN" };
    state = { ...state, players: state.players.map((p) => (p.id === "m1" ? { ...p, isAlive: false, revealedRole: "HULGAICH" } : p)) };

    const reset = resetGame(state, NOW);
    expect(reset.status).toBe("LOBBY");
    expect(reset.phase).toBe("LOBBY");
    expect(reset.winner).toBeNull();
    expect(reset.dayNumber).toBe(0);
    expect(reset.nightNumber).toBe(0);
    expect(reset.roundSeed).toBe(state.roundSeed + 1);
    expect(reset.players.map((p) => p.id)).toEqual(["m1", "c1"]); // same roster
    for (const p of reset.players) {
      expect(p.role).toBeNull();
      expect(p.jokerGroup).toBeNull();
      expect(p.isAlive).toBe(true);
      expect(p.isReady).toBe(false);
      expect(p.revealedRole).toBeNull();
    }
  });

  it("requires everyone to press ready again before the next game can start", () => {
    const state = resetGame(makeRoomWithPlayers(6, true), NOW);
    expect(isReadyToStart(state)).toBe(false);
  });
});
