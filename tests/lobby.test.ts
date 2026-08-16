import { describe, expect, it } from "vitest";
import {
  addPlayer,
  assertCanJoinRoom,
  isReadyToStart,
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
});
