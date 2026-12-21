import { startingPosition, parsePgn } from "chessops/pgn";
import { makeSanAndPlay, parseSan } from "chessops/san";
import { makeFen } from "chessops/fen";
import { makeUci } from "chessops/util";
import type { Position } from "chessops/chess";

import {
  DEFAULT_ENDGAME_MATERIAL_LIMIT,
  DEFAULT_OPENING_PLY_LIMIT,
  type Color,
  type GameMeta,
  type Phase,
  type Ply,
} from "./types.js";

export class PgnError extends Error {
  override name = "PgnError";
}

const PIECE_POINTS: Record<string, number> = {
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
};

/** Puntos de material no peatonal de ambos lados. El rey y los peones no cuentan. */
export function nonPawnMaterial(position: Position): number {
  let total = 0;
  for (const [, piece] of position.board) {
    total += PIECE_POINTS[piece.role] ?? 0;
  }
  return total;
}

export interface PhaseConfig {
  openingPlyLimit?: number;
  endgameMaterialLimit?: number;
}

export function phaseFor(ply: number, material: number, config: PhaseConfig = {}): Phase {
  const openingLimit = config.openingPlyLimit ?? DEFAULT_OPENING_PLY_LIMIT;
  const endgameLimit = config.endgameMaterialLimit ?? DEFAULT_ENDGAME_MATERIAL_LIMIT;

  if (ply < openingLimit) {
    return "opening";
  }
  return material <= endgameLimit ? "endgame" : "middlegame";
}

export interface ParsedGame {
  meta: GameMeta;
  plies: Ply[];
}

/**
 * Parsea la primera partida de un PGN y devuelve su línea principal.
 * Las variantes se ignoran; una jugada ilegal corta con error en lugar de
 * producir un reporte silenciosamente incorrecto.
 */
export function parseGame(pgn: string, config: PhaseConfig = {}): ParsedGame {
  const games = parsePgn(pgn);
  const game = games[0];
  if (!game) {
    throw new PgnError("El PGN no contiene ninguna partida");
  }

  const headers: Record<string, string> = {};
  for (const [key, value] of game.headers) {
    headers[key] = value;
  }

  const start = startingPosition(game.headers);
  let position: Position;
  try {
    position = start.unwrap();
  } catch (cause) {
    throw new PgnError(`Posición inicial inválida: ${(cause as Error).message}`);
  }
  const plies: Ply[] = [];
  let index = 0;

  for (const node of game.moves.mainline()) {
    if (position.isEnd()) {
      break;
    }
    const move = parseSan(position, node.san);
    if (!move) {
      throw new PgnError(`Jugada ilegal en el ply ${index + 1}: ${node.san}`);
    }

    const color: Color = position.turn;
    const moveNumber = position.fullmoves;
    const fenBefore = makeFen(position.toSetup());
    const uci = makeUci(move);
    const phase = phaseFor(index, nonPawnMaterial(position), config);
    const san = makeSanAndPlay(position, move);
    const fenAfter = makeFen(position.toSetup());

    plies.push({ ply: index, moveNumber, color, san, uci, fenBefore, fenAfter, phase });
    index += 1;
  }

  return {
    meta: {
      headers,
      result: headers.Result ?? "*",
      plies: plies.length,
      white: headers.White,
      black: headers.Black,
    },
    plies,
  };
}
