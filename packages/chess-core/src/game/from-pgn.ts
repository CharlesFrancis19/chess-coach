import type { GameMeta } from "../model/chess.js";
import { parseGame } from "../notation/parse-pgn.js";
import { PgnError } from "../shared/errors.js";
import { createGame, playSan } from "./state.js";
import type { GameState, PgnResult } from "./types.js";

export interface ImportedGame {
  game: GameState;
  meta: GameMeta;
}

function isPgnResult(value: string | undefined): value is PgnResult {
  return value === "1-0" || value === "0-1" || value === "1/2-1/2" || value === "*";
}

/**
 * Convierte un PGN en una partida de solo lectura. Reaplica la línea principal
 * sobre el tablero para que el resto de la app pueda analizarla y mostrarla.
 */
export function createGameFromPgn(pgn: string): ImportedGame {
  const parsed = parseGame(pgn);
  if (parsed.plies.length === 0) {
    throw new PgnError("El PGN no contiene jugadas");
  }

  let game = createGame(parsed.plies[0]!.fenBefore);
  for (const ply of parsed.plies) {
    game = playSan(game, ply.san);
  }

  const headerResult = isPgnResult(parsed.meta.result) ? parsed.meta.result : undefined;
  const result =
    headerResult === "*" && game.result !== "*" ? game.result : (headerResult ?? game.result);

  return {
    game: { ...game, status: "imported", result },
    meta: parsed.meta,
  };
}
