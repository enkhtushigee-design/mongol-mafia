import { describe, expect, it } from "vitest";
import {
  checkGroupConsensus,
  confirmNightAction,
  forceResolveNightGroup,
  startDoctorPhase,
  startHulgaichPhase,
  startNight,
  startPolicePhase,
  submitNightTarget,
} from "@/lib/game/engine";
import { GameEngineError } from "@/lib/game/types";
import { makeInProgressRoom, makePlayerWithRole, NOW } from "./helpers";

function twoHulgaichRoom() {
  const room = makeInProgressRoom([
    makePlayerWithRole("m1", "Энх", "HULGAICH"),
    makePlayerWithRole("m2", "Билгүүн", "HULGAICH"),
    makePlayerWithRole("doc", "Ану", "DOCTOR"),
    makePlayerWithRole("pol", "Тэмүүлэн", "POLICE"),
    makePlayerWithRole("c1", "Бат", "CITIZEN"),
  ]);
  return startHulgaichPhase(startNight(room, NOW), NOW);
}

describe("Хулгайч unanimous target rule", () => {
  it("does not resolve until both awake Хулгайч pick and confirm the same target", () => {
    let state = twoHulgaichRoom();
    expect(checkGroupConsensus(state, "HULGAICH").resolved).toBe(false);

    state = submitNightTarget(state, "HULGAICH", "m1", "c1");
    state = confirmNightAction(state, "HULGAICH", "m1");
    expect(checkGroupConsensus(state, "HULGAICH").resolved).toBe(false); // m2 hasn't acted

    state = submitNightTarget(state, "HULGAICH", "m2", "c1");
    state = confirmNightAction(state, "HULGAICH", "m2");
    const consensus = checkGroupConsensus(state, "HULGAICH");
    expect(consensus.resolved).toBe(true);
    expect(consensus.target).toBe("c1");
  });

  it("flags a conflict when confirmed targets differ, and un-confirms a player who changes their pick", () => {
    let state = twoHulgaichRoom();
    state = submitNightTarget(state, "HULGAICH", "m1", "c1");
    state = confirmNightAction(state, "HULGAICH", "m1");
    state = submitNightTarget(state, "HULGAICH", "m2", "doc");
    state = confirmNightAction(state, "HULGAICH", "m2");

    const conflict = checkGroupConsensus(state, "HULGAICH");
    expect(conflict.resolved).toBe(false);
    expect(conflict.conflict).toBe(true);

    // m2 changes their mind to match m1 -> their confirmation resets until they reconfirm
    state = submitNightTarget(state, "HULGAICH", "m2", "c1");
    const m2Entry = state.nightActions.HULGAICH.find((e) => e.playerId === "m2")!;
    expect(m2Entry.confirmed).toBe(false);

    state = confirmNightAction(state, "HULGAICH", "m2");
    expect(checkGroupConsensus(state, "HULGAICH").resolved).toBe(true);
  });

  it("a single awake Хулгайч can resolve alone", () => {
    const room = makeInProgressRoom([
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("doc", "Ану", "DOCTOR"),
      makePlayerWithRole("pol", "Тэмүүлэн", "POLICE"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
      makePlayerWithRole("c2", "Сарнай", "CITIZEN"),
    ]);
    let state = startHulgaichPhase(startNight(room, NOW), NOW);
    state = submitNightTarget(state, "HULGAICH", "m1", "c1");
    state = confirmNightAction(state, "HULGAICH", "m1");
    expect(checkGroupConsensus(state, "HULGAICH").resolved).toBe(true);
  });

  it("rejects a target selection from someone who isn't awake in that group", () => {
    const state = twoHulgaichRoom();
    expect(() => submitNightTarget(state, "HULGAICH", "doc", "c1")).toThrow(GameEngineError);
  });

  it("rejects a Хулгайч targeting itself", () => {
    const state = twoHulgaichRoom();
    expect(() => submitNightTarget(state, "HULGAICH", "m1", "m1")).toThrow(/Өөрийгөө/);
  });

  it("rejects targeting a dead player", () => {
    let state = twoHulgaichRoom();
    state = { ...state, players: state.players.map((p) => (p.id === "c1" ? { ...p, isAlive: false } : p)) };
    expect(() => submitNightTarget(state, "HULGAICH", "m1", "c1")).toThrow(/Буруу сонголт/);
  });

  it("timeout fallback resolves by plurality instead of getting permanently stuck", () => {
    let state = twoHulgaichRoom();
    state = submitNightTarget(state, "HULGAICH", "m1", "c1");
    state = confirmNightAction(state, "HULGAICH", "m1");
    // m2 never acts -> timeout fallback should still find c1 as the plurality pick.
    const forced = forceResolveNightGroup(state, "HULGAICH", () => 0);
    expect(forced).toBe("c1");
  });
});

describe("Эмч unanimous protection rule", () => {
  it("requires all awake doctors (incl. Joker-as-doctor) to agree", () => {
    const room = makeInProgressRoom([
      makePlayerWithRole("joker", "Сарнай", "JOKER", "DOCTOR"),
      makePlayerWithRole("doc", "Ану", "DOCTOR"),
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("pol", "Тэмүүлэн", "POLICE"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
    ]);
    let state = startDoctorPhase(startNight(room, NOW), NOW);
    expect(state.nightActions.DOCTOR.map((e) => e.playerId).sort()).toEqual(["doc", "joker"]);

    state = submitNightTarget(state, "DOCTOR", "doc", "c1");
    state = confirmNightAction(state, "DOCTOR", "doc");
    expect(checkGroupConsensus(state, "DOCTOR").resolved).toBe(false);

    state = submitNightTarget(state, "DOCTOR", "joker", "m1");
    state = confirmNightAction(state, "DOCTOR", "joker");
    expect(checkGroupConsensus(state, "DOCTOR").conflict).toBe(true);

    state = submitNightTarget(state, "DOCTOR", "joker", "c1");
    state = confirmNightAction(state, "DOCTOR", "joker");
    expect(checkGroupConsensus(state, "DOCTOR").resolved).toBe(true);
  });
});

describe("empty night group auto-skip", () => {
  it("skips DOCTOR_PHASE entirely (straight to POLICE_PHASE) when the only Doctor is dead and no Joker covers it", () => {
    let state = makeInProgressRoom([
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("doc", "Ану", "DOCTOR"),
      makePlayerWithRole("pol", "Тэмүүлэн", "POLICE"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
      makePlayerWithRole("c2", "Сарнай", "CITIZEN"),
    ]);
    state = { ...state, players: state.players.map((p) => (p.id === "doc" ? { ...p, isAlive: false } : p)) };
    state = startNight(state, NOW);
    // Directly exercise startDoctorPhase (as the engine does right after the
    // Хулгайч phase resolves) with a dead Doctor and no Joker standing in.
    state = startDoctorPhase(state, NOW);
    expect(state.phase).toBe("POLICE_PHASE");
    expect(state.nightActions.DOCTOR).toHaveLength(0);
    expect(state.nightActions.POLICE).toHaveLength(1);
  });

  it("still stops at HULGAICH_PHASE (does not over-skip) when Doctor AND Police are both dead but Хулгайч remain", () => {
    let state = makeInProgressRoom([
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("doc", "Ану", "DOCTOR"),
      makePlayerWithRole("pol", "Тэмүүлэн", "POLICE"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
    ]);
    state = {
      ...state,
      players: state.players.map((p) => (["doc", "pol"].includes(p.id) ? { ...p, isAlive: false } : p)),
    };
    state = startHulgaichPhase(startNight(state, NOW), NOW);
    // m1 (Хулгайч) is still awake, so it should stop there, not skip ahead.
    expect(state.phase).toBe("HULGAICH_PHASE");
    expect(state.nightActions.HULGAICH).toHaveLength(1);
  });
});

describe("Цагдаа unanimous investigation rule (3-way with Joker)", () => {
  it("all three (2 police + joker) must agree before the investigation resolves", () => {
    const room = makeInProgressRoom([
      makePlayerWithRole("joker", "Сарнай", "JOKER", "POLICE"),
      makePlayerWithRole("pol1", "Тэмүүлэн", "POLICE"),
      makePlayerWithRole("pol2", "Оюун", "POLICE"),
      makePlayerWithRole("m1", "Энх", "HULGAICH"),
      makePlayerWithRole("m2", "Билгүүн", "HULGAICH"),
      makePlayerWithRole("doc", "Ану", "DOCTOR"),
      makePlayerWithRole("c1", "Бат", "CITIZEN"),
      makePlayerWithRole("c2", "Дулмаа", "CITIZEN"),
      makePlayerWithRole("c3", "Golden", "CITIZEN"),
    ]);
    let state = startPolicePhase(startNight(room, NOW), NOW);
    expect(state.nightActions.POLICE).toHaveLength(3);

    for (const id of ["joker", "pol1", "pol2"]) {
      state = submitNightTarget(state, "POLICE", id, "m1");
      state = confirmNightAction(state, "POLICE", id);
    }
    expect(checkGroupConsensus(state, "POLICE").resolved).toBe(true);
    expect(checkGroupConsensus(state, "POLICE").target).toBe("m1");
  });
});
