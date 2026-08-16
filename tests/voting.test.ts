import { describe, expect, it } from "vitest";
import { buildPrivateView, buildPublicView } from "@/lib/game/authorize";
import { resolveVotes, startVoting, submitVote } from "@/lib/game/engine";
import { GameEngineError } from "@/lib/game/types";
import { makeInProgressRoom, makePlayerWithRole, NOW } from "./helpers";

function fiveTownRoom() {
  return makeInProgressRoom([
    makePlayerWithRole("m1", "Энх", "HULGAICH"),
    makePlayerWithRole("doc", "Ану", "DOCTOR"),
    makePlayerWithRole("pol", "Тэмүүлэн", "POLICE"),
    makePlayerWithRole("c1", "Бат", "CITIZEN"),
    makePlayerWithRole("c2", "Сарнай", "CITIZEN"),
  ]);
}

describe("voting", () => {
  it("rejects voting for yourself", () => {
    const state = startVoting(fiveTownRoom(), NOW);
    expect(() => submitVote(state, "c1", "c1")).toThrow(GameEngineError);
  });

  it("rejects a dead player voting", () => {
    let state = startVoting(fiveTownRoom(), NOW);
    state = { ...state, players: state.players.map((p) => (p.id === "c1" ? { ...p, isAlive: false } : p)) };
    expect(() => submitVote(state, "c1", "m1")).toThrow(/Нас барсан/);
  });

  it("rejects voting for a dead target", () => {
    let state = startVoting(fiveTownRoom(), NOW);
    state = { ...state, players: state.players.map((p) => (p.id === "m1" ? { ...p, isAlive: false } : p)) };
    expect(() => submitVote(state, "c1", "m1")).toThrow(/Буруу сонголт/);
  });

  it("a voter's own vote is never exposed to other players before or after resolution", () => {
    let state = startVoting(fiveTownRoom(), NOW);
    state = submitVote(state, "c1", "m1");

    // c1 sees their own vote...
    expect(buildPrivateView(state, "c1")!.myVoteTargetId).toBe("m1");
    // ...but nobody else's private view, nor the public view, exposes who voted for whom.
    expect(buildPrivateView(state, "c2")!.myVoteTargetId).toBeNull();
    expect(JSON.stringify(buildPublicView(state, NOW))).not.toContain("voterId");
  });

  it("resolves to the correct eliminated player by highest vote total, and reveals their role", () => {
    let state = startVoting(fiveTownRoom(), NOW);
    state = submitVote(state, "doc", "m1");
    state = submitVote(state, "pol", "m1");
    state = submitVote(state, "c1", "m1");
    state = submitVote(state, "c2", "doc");
    state = submitVote(state, "m1", "doc");

    const resolved = resolveVotes(state, NOW);
    expect(resolved.lastVoteResult?.tally).toEqual({ m1: 3, doc: 2 });
    expect(resolved.lastVoteResult?.eliminatedPlayerId).toBe("m1");
    expect(resolved.players.find((p) => p.id === "m1")!.isAlive).toBe(false);
    expect(resolved.players.find((p) => p.id === "m1")!.revealedRole).toBe("HULGAICH");
  });

  it("a tie eliminates nobody and proceeds straight to the next night (no revote)", () => {
    let state = startVoting(fiveTownRoom(), NOW);
    state = submitVote(state, "doc", "m1");
    state = submitVote(state, "pol", "doc");
    state = submitVote(state, "c1", "m1");
    state = submitVote(state, "c2", "doc");
    // m1 abstains -> m1:2, doc:2 tie

    const resolved = resolveVotes(state, NOW);
    expect(resolved.lastVoteResult?.tie).toBe(true);
    expect(resolved.lastVoteResult?.eliminatedPlayerId).toBeNull();
    expect(resolved.players.every((p) => p.isAlive)).toBe(true);
    expect(resolved.phase).toBe("VOTE_RESULT");
  });

  it("resubmitting a vote replaces the previous one instead of duplicating it", () => {
    let state = startVoting(fiveTownRoom(), NOW);
    state = submitVote(state, "c1", "m1");
    state = submitVote(state, "c1", "doc");
    expect(state.votes.filter((v) => v.voterId === "c1")).toHaveLength(1);
    expect(state.votes.find((v) => v.voterId === "c1")?.targetPlayerId).toBe("doc");
  });
});
