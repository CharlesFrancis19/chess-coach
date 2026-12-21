/** Color de una pieza o del lado que mueve. */
export type Color = "white" | "black";

/** Fase de la partida, derivada de la jugada y del material. */
export type Phase = "opening" | "middlegame" | "endgame";

export type Classification = "best" | "good" | "inaccuracy" | "mistake" | "blunder";

/**
 * Evaluación de una posición, tal como la entrega el motor.
 * `cp` está en centipeones **desde la perspectiva del lado que mueve**,
 * que es la convención nativa de UCI. El reporte normaliza a blancas.
 */
export interface PositionEval {
  cp: number;
  /** Jugadas para mate, positivas si el lado que mueve da mate. */
  mate?: number;
  /** Mejor jugada en UCI, desde la posición evaluada. */
  bestUci?: string;
  /** Mejor línea en SAN, desde la posición evaluada. */
  bestLineSan?: string[];
  /** Profundidad alcanzada por el motor. */
  depth?: number;
}

/** Una jugada de la partida, sin evaluación. */
export interface Ply {
  /** Índice 0-based dentro de la línea principal. */
  ply: number;
  /** Número de jugada 1-based, como se escribe en notaciónalgebraica. */
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  phase: Phase;
}

/** Una jugada con su evaluación y clasificación. */
export interface PlyAnalysis extends Ply {
  /** Centipeones desde blancas. */
  evalBefore: number;
  /** Centipeones desde blancas. */
  evalAfter: number;
  /** Pérdida en centipeones desde la perspectiva del que movió. */
  cpLoss: number;
  classification: Classification;
  /** Mejor jugada disponible antes de esta, en UCI. */
  bestUci?: string;
  /** Mejor línea disponible antes de esta, en SAN. */
  bestLineSan: string[];
  /** Mate disponible antes de la jugada, desde la perspectiva del que movió. */
  mateBefore?: number;
}

export interface AccuracyMetrics {
  /** 0..100 */
  accuracy: number;
  /** Pérdida media en centipeones por jugada. */
  acpl: number;
  /** Cantidad de jugadas evaluadas. */
  moves: number;
}

export interface GameMetrics {
  white: AccuracyMetrics;
  black: AccuracyMetrics;
}

export interface WeaknessTag {
  id: string;
  label: string;
  /** Jugadas (0-based) que sostienen la etiqueta. */
  plies: number[];
  count: number;
}

export interface EngineInfo {
  name: string;
  version: string;
  depth: number;
}

export interface GameMeta {
  headers: Record<string, string>;
  result: string;
  plies: number;
  white?: string;
  black?: string;
}

/** Artefacto determinístico. Es la única fuente de verdad del coach. */
export interface GameReport {
  version: 1;
  engine: EngineInfo;
  game: GameMeta;
  plies: PlyAnalysis[];
  metrics: GameMetrics;
  weaknesses: WeaknessTag[];
  generatedAt: string;
}

export interface ClassificationThresholds {
  /** A partir de esta pérdida es inexactitud. */
  inaccuracy: number;
  /** A partir de esta pérdida es error. */
  mistake: number;
  /** A partir de esta pérdida es error grave. */
  blunder: number;
}

export interface ReportConfig {
  thresholds?: ClassificationThresholds;
  /** Hasta esta cantidad de plies se considera apertura. */
  openingPlyLimit?: number;
  /** Material no peatonal (dos lados) a partir del cual es final. */
  endgameMaterialLimit?: number;
}

export const DEFAULT_THRESHOLDS: ClassificationThresholds = {
  inaccuracy: 20,
  mistake: 50,
  blunder: 100,
};

export const DEFAULT_OPENING_PLY_LIMIT = 24;
export const DEFAULT_ENDGAME_MATERIAL_LIMIT = 20;
