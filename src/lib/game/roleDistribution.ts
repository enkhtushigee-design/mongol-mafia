import { GameEngineError } from "./types";

export interface RoleDistribution {
  joker: number;
  hulgaich: number;
  police: number;
  doctor: number;
  citizen: number;
}

// Predefined balance table — NOT a formula. Must match the spec exactly.
// Players -> { Joker, Хулгайч, Цагдаа, Эмч, Энгийн иргэн }
const ROLE_TABLE: Record<number, RoleDistribution> = {
  5: { joker: 0, hulgaich: 1, police: 1, doctor: 1, citizen: 2 },
  6: { joker: 0, hulgaich: 2, police: 1, doctor: 1, citizen: 2 },
  7: { joker: 1, hulgaich: 2, police: 1, doctor: 1, citizen: 2 },
  8: { joker: 1, hulgaich: 2, police: 2, doctor: 1, citizen: 2 },
  9: { joker: 1, hulgaich: 2, police: 2, doctor: 1, citizen: 3 },
  10: { joker: 1, hulgaich: 3, police: 2, doctor: 1, citizen: 3 },
  11: { joker: 1, hulgaich: 3, police: 2, doctor: 1, citizen: 4 },
  12: { joker: 1, hulgaich: 3, police: 3, doctor: 1, citizen: 4 },
  13: { joker: 1, hulgaich: 4, police: 3, doctor: 1, citizen: 4 },
  14: { joker: 1, hulgaich: 4, police: 3, doctor: 1, citizen: 5 },
  15: { joker: 1, hulgaich: 4, police: 3, doctor: 1, citizen: 6 },
  16: { joker: 1, hulgaich: 5, police: 3, doctor: 1, citizen: 6 },
  17: { joker: 1, hulgaich: 5, police: 4, doctor: 1, citizen: 6 },
  18: { joker: 1, hulgaich: 5, police: 4, doctor: 1, citizen: 7 },
  19: { joker: 1, hulgaich: 6, police: 4, doctor: 1, citizen: 7 },
  20: { joker: 1, hulgaich: 6, police: 4, doctor: 1, citizen: 8 },
};

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 20;

export function getRoleDistribution(playerCount: number): RoleDistribution {
  const dist = ROLE_TABLE[playerCount];
  if (!dist) {
    throw new GameEngineError(
      "INVALID_PLAYER_COUNT",
      `${MIN_PLAYERS}-${MAX_PLAYERS} тоглогчтой байх ёстой (${playerCount} тоглогч байна).`
    );
  }
  const total = dist.joker + dist.hulgaich + dist.police + dist.doctor + dist.citizen;
  if (total !== playerCount) {
    // Defensive invariant check — the table must always sum to playerCount.
    throw new GameEngineError(
      "ROLE_TABLE_CORRUPT",
      `Дүрийн тоо (${total}) тоглогчийн тоотой (${playerCount}) таарахгүй байна.`
    );
  }
  return dist;
}
