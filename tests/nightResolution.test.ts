import { describe, expect, it } from "vitest";
import { resolveNight, resolvePolicePhase } from "@/lib/game/engine";
import { makeInProgressRoom, makePlayerWithRole, NOW } from "./helpers";
import type { RoomState } from "@/lib/game/types";

function baseRoom(): RoomState {
  return makeInProgressRoom([
    makePlayerWithRole("m1", "Энх", "HULGAICH"),
    makePlayerWithRole("doc", "Ану", "DOCTOR"),
    makePlayerWithRole("pol", "Тэмүүлэн", "POLICE"),
    makePlayerWithRole("c1", "Бат", "CITIZEN"),
    makePlayerWithRole("c2", "Сарнай", "CITIZEN"),
  ]);
}

describe("night resolution (ХОТ СЭРЭЭРЭЙ)", () => {
  it("kills the Хулгайч target when nobody protected them", () => {
    const state = { ...baseRoom(), pendingHulgaichTarget: "c1", pendingDoctorTarget: null };
    const resolved = resolveNight(state, NOW);
    const victim = resolved.players.find((p) => p.id === "c1")!;
    expect(victim.isAlive).toBe(false);
    expect(victim.revealedRole).toBe("CITIZEN");
    expect(resolved.lastNightResult).toEqual({ nightNumber: 0, killedPlayerId: "c1", killedRole: "CITIZEN" });
    expect(resolved.phase).toBe("MORNING");
  });

  it("the target survives when the Doctor protected exactly that player", () => {
    const state = { ...baseRoom(), pendingHulgaichTarget: "c1", pendingDoctorTarget: "c1" };
    const resolved = resolveNight(state, NOW);
    const victim = resolved.players.find((p) => p.id === "c1")!;
    expect(victim.isAlive).toBe(true);
    expect(victim.revealedRole).toBeNull();
    expect(resolved.lastNightResult?.killedPlayerId).toBeNull();
  });

  it("protecting the wrong player does not save the actual target", () => {
    const state = { ...baseRoom(), pendingHulgaichTarget: "c1", pendingDoctorTarget: "c2" };
    const resolved = resolveNight(state, NOW);
    expect(resolved.players.find((p) => p.id === "c1")!.isAlive).toBe(false);
    expect(resolved.players.find((p) => p.id === "c2")!.isAlive).toBe(true);
  });

  it("never reveals the Doctor's identity or who they protected in the public night result", () => {
    const state = { ...baseRoom(), pendingHulgaichTarget: "c1", pendingDoctorTarget: "c1" };
    const resolved = resolveNight(state, NOW);
    expect(JSON.stringify(resolved.lastNightResult)).not.toMatch(/doc/);
  });
});

describe("Цагдаа investigation result", () => {
  it("correctly reports a Хулгайч target as ХУЛГАЙЧ", () => {
    let state = baseRoom();
    state = {
      ...state,
      phase: "POLICE_PHASE",
      nightActions: {
        ...state.nightActions,
        POLICE: [{ playerId: "pol", targetPlayerId: "m1", confirmed: true }],
      },
    };
    const resolved = resolvePolicePhase(state);
    expect(resolved.lastPoliceResult).toEqual({ nightNumber: 0, targetPlayerId: "m1", isHulgaich: true });
  });

  it("correctly reports a non-Хулгайч target as ХУЛГАЙЧ БИШ", () => {
    let state = baseRoom();
    state = {
      ...state,
      phase: "POLICE_PHASE",
      nightActions: {
        ...state.nightActions,
        POLICE: [{ playerId: "pol", targetPlayerId: "c1", confirmed: true }],
      },
    };
    const resolved = resolvePolicePhase(state);
    expect(resolved.lastPoliceResult?.isHulgaich).toBe(false);
  });
});
