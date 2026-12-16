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

/**
 * Los mates se codifican como un valor de centipeones grande y decreciente
 * con la distancia, para que sigan siendo comparables entre posiciones.
 */
export const MATE_CP = 10000;

export const DEFAULT_THRESHOLDS: ClassificationThresholds = {
  inaccuracy: 20,
  mistake: 50,
  blunder: 100,
};

export const DEFAULT_OPENING_PLY_LIMIT = 24;
export const DEFAULT_ENDGAME_MATERIAL_LIMIT = 20;
