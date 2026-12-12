import { startingPosition, parsePgn } from "chessops/pgn";
import { makeSanAndPlay, parseSan } from "chessops/san";
import { makeFen } from "chessops/fen";
import { makeUci } from "chessops/util";
import type { Position } from "chessops/chess";

import type { Color, GameMeta, Ply } from "../model/chess.js";
import { PgnError } from "../shared/errors.js";
import { nonPawnMaterial, phaseFor, type PhaseConfig } from "./phase.js";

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
    // `isEnd()` también incluye material insuficiente; acá interesa cortar
    // solo cuando no quedan jugadas legales (mate o ahogado).
    if (position.isCheckmate() || position.isStalemate()) {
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
