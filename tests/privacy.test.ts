import { describe, expect, it } from "vitest";
import { buildPrivateView, buildPublicView } from "@/lib/game/authorize";
import { confirmNightAction, resolvePolicePhase, startHulgaichPhase, startNight, startPolicePhase, submitNightTarget } from "@/lib/game/engine";
import { makeInProgressRoom, makePlayerWithRole, NOW } from "./helpers";

function nineTownRoom() {
  return makeInProgressRoom([
    makePlayerWithRole("joker", "Сарнай", "JOKER", "POLICE"),
    makePlayerWithRole("m1", "Энх", "HULGAICH"),
    makePlayerWithRole("m2", "Билгүүн", "HULGAICH"),
    makePlayerWithRole("pol1", "Тэмүүлэн", "POLICE"),
    makePlayerWithRole("pol2", "Оюун", "POLICE"),
    makePlayerWithRole("doc", "Ану", "DOCTOR"),
    makePlayerWithRole("c1", "Бат", "CITIZEN"),
    makePlayerWithRole("c2", "Дулмаа", "CITIZEN"),
    makePlayerWithRole("c3", "Golden", "CITIZEN"),
  ]);
}

describe("private group visibility", () => {
  it("only the awake Хулгайч group receives awakeGroup data during HULGAICH_PHASE", () => {
    const state = startHulgaichPhase(startNight(nineTownRoom(), NOW), NOW);

    const m1View = buildPrivateView(state, "m1")!;
    expect(m1View.awakeGroup?.phase).toBe("HULGAICH");
    expect(m1View.awakeGroup?.members.map((m) => m.playerId).sort()).toEqual(["m1", "m2"]);

    for (const outsider of ["pol1", "pol2", "doc", "c1", "joker"]) {
      const view = buildPrivateView(state, outsider)!;
      expect(view.awakeGroup).toBeNull();
    }
  });

  it("an unauthorized player cannot read Хулгайч selections/confirmations even indirectly", () => {
    let state = startHulgaichPhase(startNight(nineTownRoom(), NOW), NOW);
    state = submitNightTarget(state, "HULGAICH", "m1", "c1");
    state = confirmNightAction(state, "HULGAICH", "m1");

    const citizenView = buildPrivateView(state, "c1")!;
    expect(citizenView.awakeGroup).toBeNull();
    expect(JSON.stringify(citizenView)).not.toContain("myTarget");

    // The public view (what every client can otherwise see) must not leak targets/confirmations.
    const publicView = buildPublicView(state, NOW);
    for (const p of publicView.players) {
      expect((p as unknown as { targetPlayerId?: string }).targetPlayerId).toBeUndefined();
      expect((p as unknown as { confirmed?: boolean }).confirmed).toBeUndefined();
    }
  });

  it("only the police group (incl. Joker-as-police) receives the investigation result", () => {
    let state = startPolicePhase(nineTownRoom(), NOW);
    state = submitNightTarget(state, "POLICE", "pol1", "m1");
    state = confirmNightAction(state, "POLICE", "pol1");
    state = submitNightTarget(state, "POLICE", "pol2", "m1");
    state = confirmNightAction(state, "POLICE", "pol2");
    state = submitNightTarget(state, "POLICE", "joker", "m1");
    state = confirmNightAction(state, "POLICE", "joker");
    state = resolvePolicePhase(state);

    for (const id of ["pol1", "pol2", "joker"]) {
      const view = buildPrivateView(state, id)!;
      expect(view.policeResult).toEqual({ nightNumber: 0, targetPlayerId: "m1", isHulgaich: true });
    }
    for (const outsider of ["m1", "m2", "doc", "c1"]) {
      const view = buildPrivateView(state, outsider)!;
      expect(view.policeResult).toBeNull();
    }
  });

  it("a sleeping (non-awake) player's view carries no awake-group or result info at all", () => {
    const state = startHulgaichPhase(startNight(nineTownRoom(), NOW), NOW);
    const view = buildPrivateView(state, "c1")!;
    expect(view.awakeGroup).toBeNull();
    expect(view.policeResult).toBeNull();
  });
});
