import type { GameMeta, Ply } from "../model/chess.js";
import type { Classification } from "../model/evaluation.js";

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
  /** Profundidad de la pasada base. */
  depth: number;
  /** Profundidad de la pasada profunda sobre las peores jugadas. */
  deepDepth?: number;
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
