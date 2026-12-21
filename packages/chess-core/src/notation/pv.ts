import { makeSanAndPlay } from "chessops/san";
import { isNormal } from "chessops/types";
import { parseUci } from "chessops/util";

import { loadPosition } from "../game/position.js";

/**
 * Convierte una variante principal en UCI a SAN desde una posición.
 * Se detiene en la primera jugada ilegal en lugar de inventar el resto.
 */
export function pvToSan(fen: string, pvUci: readonly string[]): string[] {
  const position = loadPosition(fen);
  const sans: string[] = [];

  for (const uci of pvUci) {
    const move = parseUci(uci);
    if (!move || !isNormal(move) || !position.isLegal(move)) {
      break;
    }
    sans.push(makeSanAndPlay(position, move));
  }

  return sans;
}
