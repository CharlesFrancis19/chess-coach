import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";

import { MATE_CP } from "../evaluation/normalize.js";
import type { PositionEval } from "../model/evaluation.js";
import { GameError } from "../shared/errors.js";

/**
 * Evaluación determinística de posiciones terminales. El motor no devuelve
 * nada cuando no hay jugadas legales, así que el análisis la resuelve acá.
 */
export function terminalEval(fen: string): PositionEval | null {
  const position = loadPosition(fen);
  if (position.isCheckmate()) {
    // El lado que mueve está en mate: pierde.
    return { cp: -MATE_CP };
  }
  if (position.isStalemate() || position.isInsufficientMaterial()) {
    return { cp: 0 };
  }
  return null;
}

/** Carga una posición desde FEN o falla con un error de dominio. */
export function loadPosition(fen: string): Chess {
  try {
    const setup = parseFen(fen).unwrap();
    return Chess.fromSetup(setup).unwrap();
  } catch (cause) {
    throw new GameError("INVALID_POSITION", `FEN inválido: ${(cause as Error).message}`);
  }
}
