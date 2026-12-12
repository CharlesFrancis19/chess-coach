import type { Position } from "chessops/chess";

import {
  DEFAULT_ENDGAME_MATERIAL_LIMIT,
  DEFAULT_OPENING_PLY_LIMIT,
  type Phase,
} from "../model/index.js";

const PIECE_POINTS: Record<string, number> = {
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
};

export interface PhaseConfig {
  openingPlyLimit?: number;
  endgameMaterialLimit?: number;
}

/** Puntos de material no peatonal de ambos lados. El rey y los peones no cuentan. */
export function nonPawnMaterial(position: Position): number {
  let total = 0;
  for (const [, piece] of position.board) {
    total += PIECE_POINTS[piece.role] ?? 0;
  }
  return total;
}

export function phaseFor(ply: number, material: number, config: PhaseConfig = {}): Phase {
  const openingLimit = config.openingPlyLimit ?? DEFAULT_OPENING_PLY_LIMIT;
  const endgameLimit = config.endgameMaterialLimit ?? DEFAULT_ENDGAME_MATERIAL_LIMIT;

  if (ply < openingLimit) {
    return "opening";
  }
  return material <= endgameLimit ? "endgame" : "middlegame";
}
