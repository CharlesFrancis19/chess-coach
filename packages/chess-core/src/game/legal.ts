import { makeSquare, parseSquare, squareRank } from "chessops/util";
import type { Position } from "chessops/chess";

import type { GameState, LegalMove } from "./types.js";
import { loadPosition } from "./position.js";

const PROMOTIONS = ["q", "r", "b", "n"] as const;

function isPromotion(position: Position, from: number, to: number): boolean {
  const piece = position.board.get(from);
  const rank = squareRank(to);
  return piece?.role === "pawn" && (rank === 0 || rank === 7);
}

/** Todas las jugadas legales, en UCI. Incluye las cuatro promociones. */
export function legalMoves(state: GameState): LegalMove[] {
  const position = loadPosition(state.fen);
  const moves: LegalMove[] = [];

  for (const [from, destinations] of position.allDests()) {
    const fromName = makeSquare(from);
    for (const to of destinations) {
      const toName = makeSquare(to);
      if (isPromotion(position, from, to)) {
        for (const promotion of PROMOTIONS) {
          moves.push({
            from: fromName,
            to: toName,
            promotion,
            uci: `${fromName}${toName}${promotion}`,
          });
        }
      } else {
        moves.push({ from: fromName, to: toName, uci: `${fromName}${toName}` });
      }
    }
  }

  return moves;
}

/** Destinos legales desde una casilla, en notación algebraica. */
export function destsFrom(state: GameState, square: string): string[] {
  const from = parseSquare(square);
  if (from === undefined) {
    return [];
  }
  const position = loadPosition(state.fen);
  const destinations = position.dests(from);
  const names: string[] = [];
  for (const to of destinations) {
    names.push(makeSquare(to));
  }
  return names;
}

/** Indica si mover de `from` a `to` requiere elegir pieza de promoción. */
export function needsPromotion(state: GameState, from: string, to: string): boolean {
  const fromSquare = parseSquare(from);
  const toSquare = parseSquare(to);
  if (fromSquare === undefined || toSquare === undefined) {
    return false;
  }
  return isPromotion(loadPosition(state.fen), fromSquare, toSquare);
}
