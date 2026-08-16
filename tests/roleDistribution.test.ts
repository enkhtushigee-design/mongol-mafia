import { describe, expect, it } from "vitest";
import { getRoleDistribution, MAX_PLAYERS, MIN_PLAYERS } from "@/lib/game/roleDistribution";

const EXPECTED: Record<number, [number, number, number, number, number]> = {
  // players: [joker, hulgaich, police, doctor, citizen]
  5: [0, 1, 1, 1, 2],
  6: [0, 2, 1, 1, 2],
  7: [1, 2, 1, 1, 2],
  8: [1, 2, 2, 1, 2],
  9: [1, 2, 2, 1, 3],
  10: [1, 3, 2, 1, 3],
  11: [1, 3, 2, 1, 4],
  12: [1, 3, 3, 1, 4],
  13: [1, 4, 3, 1, 4],
  14: [1, 4, 3, 1, 5],
  15: [1, 4, 3, 1, 6],
  16: [1, 5, 3, 1, 6],
  17: [1, 5, 4, 1, 6],
  18: [1, 5, 4, 1, 7],
  19: [1, 6, 4, 1, 7],
  20: [1, 6, 4, 1, 8],
};

describe("getRoleDistribution", () => {
  for (const [players, [joker, hulgaich, police, doctor, citizen]] of Object.entries(EXPECTED)) {
    it(`returns the exact predefined table for ${players} players`, () => {
      const dist = getRoleDistribution(Number(players));
      expect(dist).toEqual({ joker, hulgaich, police, doctor, citizen });
    });
  }

  it("always sums to the player count for every supported size (5-20)", () => {
    for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      const dist = getRoleDistribution(n);
      const total = dist.joker + dist.hulgaich + dist.police + dist.doctor + dist.citizen;
      expect(total).toBe(n);
    }
  });

  it("rejects fewer than 5 players", () => {
    expect(() => getRoleDistribution(4)).toThrow();
  });

  it("rejects more than 20 players", () => {
    expect(() => getRoleDistribution(21)).toThrow();
  });

  it("never uses a floor(n/3)-style formula (spot check against a formula that would diverge)", () => {
    // A naive formula would give 9 players -> floor(9/3)=3 mafia. The table says 2.
    expect(getRoleDistribution(9).hulgaich).toBe(2);
  });
});
