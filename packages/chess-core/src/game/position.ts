import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";

import { GameError } from "../shared/errors.js";

/** Carga una posición desde FEN o falla con un error de dominio. */
export function loadPosition(fen: string): Chess {
  try {
    const setup = parseFen(fen).unwrap();
    return Chess.fromSetup(setup).unwrap();
  } catch (cause) {
    throw new GameError("INVALID_POSITION", `FEN inválido: ${(cause as Error).message}`);
  }
}
