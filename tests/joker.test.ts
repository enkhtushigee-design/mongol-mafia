import { describe, expect, it } from "vitest";
import { afterRoleReveal, forceJokerSleepIfExpired, setupJoker } from "@/lib/game/engine";
import { getAwakeGroup, isPlayerInAwakeGroup } from "@/lib/game/awakeGroup";
import { GameEngineError } from "@/lib/game/types";
import { makeInProgressRoom, makePlayerWithRole, NOW } from "./helpers";

function roomWithJoker() {
  return makeInProgressRoom([
    makePlayerWithRole("joker", "Сарнай", "JOKER"),
    makePlayerWithRole("m1", "Энх", "HULGAICH"),
    makePlayerWithRole("m2", "Бат", "HULGAICH"),
    makePlayerWithRole("doc", "Ану", "DOCTOR"),
    makePlayerWithRole("pol", "Тэмүүлэн", "POLICE"),
    makePlayerWithRole("c1", "Билгүүн", "CITIZEN"),
    makePlayerWithRole("c2", "Оюун", "CITIZEN"),
  ]);
}

describe("Joker setup", () => {
  it("routes to JOKER_SETUP after role reveal when a Joker exists", () => {
    const state = afterRoleReveal(roomWithJoker(), NOW);
    expect(state.phase).toBe("JOKER_SETUP");
  });

  it("skips JOKER_SETUP entirely when there is no Joker (game continues straight to night)", () => {
    const noJoker = makeInProgressRoom([
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("doc", "Ану", "DOCTOR"),
      makePlayerWithRole("pol", "Тэмүүлэн", "POLICE"),
      makePlayerWithRole("c1", "Билгүүн", "CITIZEN"),
      makePlayerWithRole("c2", "Оюун", "CITIZEN"),
    ]);
    const state = afterRoleReveal(noJoker, NOW);
    expect(state.phase).toBe("NIGHT_INTRO");
    expect(state.nightNumber).toBe(1);
  });

  it("Joker chooses ХУЛГАЙЧ -> wakes with the Хулгайч group and can act", () => {
    let state = afterRoleReveal(roomWithJoker(), NOW);
    state = setupJoker(state, "joker", "HULGAICH", NOW);
    expect(state.phase).toBe("NIGHT_INTRO");
    const joker = state.players.find((p) => p.id === "joker")!;
    expect(joker.jokerGroup).toBe("HULGAICH");
    expect(isPlayerInAwakeGroup(joker, "HULGAICH")).toBe(true);
    expect(isPlayerInAwakeGroup(joker, "DOCTOR")).toBe(false);
    expect(isPlayerInAwakeGroup(joker, "POLICE")).toBe(false);
  });

  it("Joker chooses ЭМЧ -> wakes with the Эмч group", () => {
    let state = afterRoleReveal(roomWithJoker(), NOW);
    state = setupJoker(state, "joker", "DOCTOR", NOW);
    const joker = state.players.find((p) => p.id === "joker")!;
    expect(isPlayerInAwakeGroup(joker, "DOCTOR")).toBe(true);
    expect(getAwakeGroup(state.players, "DOCTOR").map((p) => p.id).sort()).toEqual(["doc", "joker"]);
  });

  it("Joker chooses ЦАГДАА -> wakes with the Цагдаа group", () => {
    let state = afterRoleReveal(roomWithJoker(), NOW);
    state = setupJoker(state, "joker", "POLICE", NOW);
    const joker = state.players.find((p) => p.id === "joker")!;
    expect(isPlayerInAwakeGroup(joker, "POLICE")).toBe(true);
    expect(getAwakeGroup(state.players, "POLICE").map((p) => p.id).sort()).toEqual(["joker", "pol"]);
  });

  it("Joker chooses УНТАХ -> never wakes with any group", () => {
    let state = afterRoleReveal(roomWithJoker(), NOW);
    state = setupJoker(state, "joker", "SLEEP", NOW);
    const joker = state.players.find((p) => p.id === "joker")!;
    expect(isPlayerInAwakeGroup(joker, "HULGAICH")).toBe(false);
    expect(isPlayerInAwakeGroup(joker, "DOCTOR")).toBe(false);
    expect(isPlayerInAwakeGroup(joker, "POLICE")).toBe(false);
  });

  it("rejects a non-Joker trying to make the Joker choice", () => {
    const state = afterRoleReveal(roomWithJoker(), NOW);
    expect(() => setupJoker(state, "m1", "HULGAICH", NOW)).toThrow(GameEngineError);
  });

  it("defaults to SLEEP if the Joker doesn't choose before the timeout", () => {
    let state = afterRoleReveal(roomWithJoker(), NOW);
    state = forceJokerSleepIfExpired(state, NOW);
    const joker = state.players.find((p) => p.id === "joker")!;
    expect(joker.jokerGroup).toBe("SLEEP");
    expect(state.phase).toBe("NIGHT_INTRO");
  });
});
