import { describe, expect, it } from "vitest";
import { assignRoles } from "@/lib/game/assignRoles";
import { getRoleDistribution } from "@/lib/game/roleDistribution";
import { makePlayer, seededRng } from "./helpers";

describe("assignRoles", () => {
  it("assigns roles matching the distribution table exactly, for every supported size", () => {
    for (let n = 5; n <= 20; n++) {
      const players = Array.from({ length: n }, (_, i) => makePlayer(`p${i}`, `P${i}`));
      const assigned = assignRoles(players, seededRng(n));
      const dist = getRoleDistribution(n);
      const counts = { joker: 0, hulgaich: 0, police: 0, doctor: 0, citizen: 0 };
      for (const p of assigned) {
        expect(p.role).not.toBeNull();
        if (p.role === "JOKER") counts.joker++;
        if (p.role === "HULGAICH") counts.hulgaich++;
        if (p.role === "POLICE") counts.police++;
        if (p.role === "DOCTOR") counts.doctor++;
        if (p.role === "CITIZEN") counts.citizen++;
      }
      expect(counts).toEqual(dist);
    }
  });

  it("never lets two different runs of the same input produce an identical ordering (randomness sanity check)", () => {
    const players = Array.from({ length: 12 }, (_, i) => makePlayer(`p${i}`, `P${i}`));
    const a = assignRoles(players, seededRng(1)).map((p) => p.role).join(",");
    const b = assignRoles(players, seededRng(2)).map((p) => p.role).join(",");
    expect(a).not.toBe(b);
  });

  it("does not let the client pick its own role — role is always assigned by the server function", () => {
    const players = Array.from({ length: 5 }, (_, i) => ({ ...makePlayer(`p${i}`, `P${i}`), role: "JOKER" as const }));
    const assigned = assignRoles(players, seededRng(7));
    // Every input had role forced to JOKER beforehand; assignRoles must overwrite it
    // according to the distribution table (5 players -> 0 jokers), proving client-set
    // roles are never trusted.
    expect(assigned.filter((p) => p.role === "JOKER")).toHaveLength(0);
  });
});
