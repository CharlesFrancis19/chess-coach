/** Color de una pieza o del lado que mueve. */
export type Color = "white" | "black";

/** Fase de la partida, derivada de la jugada y del material. */
export type Phase = "opening" | "middlegame" | "endgame";

/** Una jugada de la partida, sin evaluación. */
export interface Ply {
  /** Índice 0-based dentro de la línea principal. */
  ply: number;
  /** Número de jugada 1-based, como se escribe en notación algebraica. */
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  phase: Phase;
}

/** Metadatos de la partida parseada. */
export interface GameMeta {
  headers: Record<string, string>;
  result: string;
  plies: number;
  white?: string;
  black?: string;
}
