import type { Classification, Color, ClassificationThresholds } from "./types.js";
import { DEFAULT_THRESHOLDS } from "./types.js";

/**
 * Pérdida en centipeones de una jugada a partir de dos evaluaciones
 * consecutivas normalizadas a blancas.
 *
 * Si la jugada fue la mejor, la posición siguiente vale lo mismo para el
 * rival: en perspectiva del que movió, la pérdida es 0.
 */
export function cpLoss(input: {
  evalBeforeCpWhite: number;
  evalAfterCpWhite: number;
  mover: Color;
}): number {
  const sign = input.mover === "white" ? 1 : -1;
  return Math.max(0, sign * (input.evalBeforeCpWhite - input.evalAfterCpWhite));
}

/** Clasifica una pérdida. `playedBest` marca la jugada que coincide con la del motor. */
export function classify(input: {
  loss: number;
  playedBest?: boolean;
  thresholds?: ClassificationThresholds;
}): Classification {
  const thresholds = input.thresholds ?? DEFAULT_THRESHOLDS;

  if (input.playedBest === true && input.loss <= thresholds.inaccuracy) {
    return "best";
  }
  if (input.loss < thresholds.inaccuracy) {
    return "good";
  }
  if (input.loss < thresholds.mistake) {
    return "inaccuracy";
  }
  if (input.loss < thresholds.blunder) {
    return "mistake";
  }
  return "blunder";
}
