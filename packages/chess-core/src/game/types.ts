import type { Color } from "../model/index.js";

/** Resultado en formato PGN. */
export type PgnResult = "1-0" | "0-1" | "1/2-1/2" | "*";

export type GameStatus =
  "active" | "checkmate" | "stalemate" | "draw" | "resigned" | "timeout" | "imported";

/** Una jugada jugada dentro de la partida viva. */
export interface GameMove {
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
}

/**
 * Estado serializable de una partida. Se guarda como FEN para que sea inmutable
 * desde afuera: cada jugada se aplica sobre una copia.
 */
export interface GameState {
  fen: string;
  moves: GameMove[];
  status: GameStatus;
  result: PgnResult;
  resignedBy?: Color;
  flaggedBy?: Color;
}

export interface LegalMove {
  from: string;
  to: string;
  promotion?: "q" | "r" | "b" | "n";
  uci: string;
}
