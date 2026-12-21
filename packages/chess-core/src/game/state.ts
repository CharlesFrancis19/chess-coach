import { normalizeMove, type Chess } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { makeSanAndPlay, parseSan } from "chessops/san";
import { isNormal, type Move } from "chessops/types";
import { INITIAL_FEN } from "chessops/fen";
import { makeUci, parseUci, squareRank } from "chessops/util";

import type { Color } from "../model/index.js";
import { GameError } from "../shared/errors.js";
import { loadPosition } from "./position.js";
import type { GameMove, GameState, GameStatus, PgnResult } from "./types.js";

function assertActive(state: GameState): void {
  if (state.status !== "active") {
    throw new GameError("GAME_OVER", `La partida ya terminó: ${state.status}`);
  }
}

function statusFromPosition(position: Chess): GameStatus {
  if (position.isCheckmate()) {
    return "checkmate";
  }
  if (position.isStalemate()) {
    return "stalemate";
  }
  if (position.isInsufficientMaterial()) {
    return "draw";
  }
  return "active";
}

function resultForWinner(winner: Color | undefined): PgnResult {
  if (winner === "white") {
    return "1-0";
  }
  if (winner === "black") {
    return "0-1";
  }
  return "1/2-1/2";
}

function resultFromPosition(position: Chess, status: GameStatus): PgnResult {
  if (status === "checkmate") {
    // Después de jugar, el lado que mueve es el que quedó en mate.
    return resultForWinner(position.turn === "white" ? "black" : "white");
  }
  if (status === "stalemate" || status === "draw") {
    return "1/2-1/2";
  }
  return "*";
}

function applyMove(state: GameState, position: Chess, move: Move, uci: string): GameState {
  if (!isNormal(move) || !position.isLegal(move)) {
    throw new GameError("ILLEGAL_MOVE", `Jugada ilegal: ${uci}`);
  }

  const color: Color = position.turn;
  const moveNumber = position.fullmoves;
  const fenBefore = makeFen(position.toSetup());
  const san = makeSanAndPlay(position, move);
  const fenAfter = makeFen(position.toSetup());
  const status = statusFromPosition(position);
  const gameMove: GameMove = {
    ply: state.moves.length,
    moveNumber,
    color,
    san,
    uci,
    fenBefore,
    fenAfter,
  };

  return {
    ...state,
    fen: fenAfter,
    moves: [...state.moves, gameMove],
    status,
    result: resultFromPosition(position, status),
  };
}

/** Crea una partida desde la posición inicial o desde un FEN. */
export function createGame(fen: string = INITIAL_FEN): GameState {
  const position = loadPosition(fen);
  const status = statusFromPosition(position);
  return {
    fen: makeFen(position.toSetup()),
    moves: [],
    status,
    result: resultFromPosition(position, status),
  };
}

/** Aplica una jugada en UCI. Si el peón corona, exige el sufijo de promoción. */
export function playUci(state: GameState, uci: string): GameState {
  assertActive(state);
  const position = loadPosition(state.fen);
  const parsed = parseUci(uci);

  if (!parsed || !isNormal(parsed)) {
    throw new GameError("ILLEGAL_MOVE", `Jugada inválida: ${uci}`);
  }

  const piece = position.board.get(parsed.from);
  const promotionRank = squareRank(parsed.to);
  const requiresPromotion = piece?.role === "pawn" && (promotionRank === 0 || promotionRank === 7);

  if (requiresPromotion && parsed.promotion === undefined) {
    throw new GameError("PROMOTION_REQUIRED", `La jugada ${uci} requiere elegir promoción`);
  }

  const move = normalizeMove(position, parsed);
  return applyMove(state, position, move, uci);
}

/** Aplica una jugada en notación algebraica (SAN). */
export function playSan(state: GameState, san: string): GameState {
  assertActive(state);
  const position = loadPosition(state.fen);
  const move = parseSan(position, san);

  if (!move) {
    throw new GameError("ILLEGAL_MOVE", `Jugada ilegal: ${san}`);
  }

  return applyMove(state, position, move, makeUci(move));
}

/** El jugador abandona. */
export function resign(state: GameState, color: Color): GameState {
  assertActive(state);
  return {
    ...state,
    status: "resigned",
    result: resultForWinner(color === "white" ? "black" : "white"),
    resignedBy: color,
  };
}

/** El jugador se quedó sin tiempo. */
export function flagOnTime(state: GameState, color: Color): GameState {
  assertActive(state);
  return {
    ...state,
    status: "timeout",
    result: resultForWinner(color === "white" ? "black" : "white"),
    flaggedBy: color,
  };
}
