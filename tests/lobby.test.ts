import { describe, expect, it } from "vitest";
import {
  addPlayer,
  assertCanJoinRoom,
  isReadyToStart,
  removePlayer,
  setPlayerConnected,
  setPlayerReady,
  startCountdown,
  startGame,
} from "@/lib/game/engine";
import { GameEngineError } from "@/lib/game/types";
import { makePlayer, makeRoomWithPlayers, NOW } from "./helpers";

describe("lobby", () => {
  it("rejects joining with an empty name", () => {
    const state = makeRoomWithPlayers(0);
    expect(() => assertCanJoinRoom(state, "   ")).toThrow(GameEngineError);
  });

  it("rejects a duplicate name in the same room (case-insensitive)", () => {
    const state = makeRoomWithPlayers(1); // "Player0"
    expect(() => assertCanJoinRoom(state, "player0")).toThrow(/аль хэдийн ашиглагдсан/);
  });

  it("rejects joining a full room (20 players)", () => {
    const state = makeRoomWithPlayers(20, false);
    expect(() => assertCanJoinRoom(state, "Overflow")).toThrow(/дүүрсэн/);
  });

  it("rejects joining once the game has started", () => {
    let state = makeRoomWithPlayers(5);
    state = startGame(state, NOW);
    expect(() => assertCanJoinRoom(state, "Latecomer")).toThrow(/эхэлсэн/);
  });

  it("is not ready to start below 5 players", () => {
    const state = makeRoomWithPlayers(4);
    expect(isReadyToStart(state)).toBe(false);
  });

  it("is not ready to start unless every CONNECTED player is ready", () => {
    let state = makeRoomWithPlayers(5, true);
    state = setPlayerReady(state, "p0", false);
    expect(isReadyToStart(state)).toBe(false);
  });

  it("disconnected players do not block readiness", () => {
    let state = makeRoomWithPlayers(6, true);
    state = setPlayerReady(state, "p5", false);
    state = setPlayerConnected(state, "p5", false);
    expect(isReadyToStart(state)).toBe(true);
  });

  it("starts a countdown once ready, and refuses to start countdown if not ready", () => {
    const notReady = makeRoomWithPlayers(5, false);
    expect(() => startCountdown(notReady, NOW)).toThrow(GameEngineError);

    const ready = makeRoomWithPlayers(5, true);
    const countingDown = startCountdown(ready, NOW);
    expect(countingDown.phase).toBe("COUNTDOWN");
    expect(countingDown.phaseEndsAt).not.toBeNull();
  });

  it("assigns a new player a proper EnginePlayer shape via addPlayer", () => {
    const state = addPlayer(makeRoomWithPlayers(0), makePlayer("p0", "Ану"));
    expect(state.players).toHaveLength(1);
    expect(state.players[0].isReady).toBe(false);
    expect(state.players[0].role).toBeNull();
  });

  it("removePlayer removes them from the lobby", () => {
    const state = removePlayer(makeRoomWithPlayers(5), "p2");
    expect(state.players).toHaveLength(4);
    expect(state.players.find((p) => p.id === "p2")).toBeUndefined();
  });

  it("removePlayer during COUNTDOWN falls back to LOBBY instead of leaving a stale timer", () => {
    let state = startCountdown(makeRoomWithPlayers(5, true), NOW);
    expect(state.phase).toBe("COUNTDOWN");
    state = removePlayer(state, "p0");
    expect(state.phase).toBe("LOBBY");
    expect(state.phaseEndsAt).toBeNull();
    expect(state.players).toHaveLength(4);
  });

  it("removePlayer refuses once the game has started", () => {
    let state = makeRoomWithPlayers(5);
    state = startGame(state, NOW);
    expect(() => removePlayer(state, "p0")).toThrow(/эхэлсэн/);
  });

  it("removePlayer rejects an unknown player id", () => {
    const state = makeRoomWithPlayers(5);
    expect(() => removePlayer(state, "not-a-real-id")).toThrow(GameEngineError);
  });
});
