import type { Color, PositionEval } from "../model/index.js";

/**
 * Los mates se codifican como un valor de centipeones grande y decreciente
 * con la distancia, para que sigan siendo comparables entre posiciones.
 */
export const MATE_CP = 10000;
const MAX_MATE_DISTANCE = 100;

/** Convierte "mate en N" (positivo si el lado que mueve da mate) a centipeones. */
export function mateToCp(mate: number): number {
  const distance = Math.min(Math.abs(mate), MAX_MATE_DISTANCE);
  const magnitude = MATE_CP - distance * 10;
  return mate > 0 ? magnitude : -magnitude;
}

/** Centipeones del motor, que ya vienen desde la perspectiva del lado que mueve. */
export function rawCp(evaluation: PositionEval): number {
  return evaluation.mate !== undefined ? mateToCp(evaluation.mate) : evaluation.cp;
}

/** Normaliza una evaluación a la perspectiva de blancas. */
export function toWhiteCp(evaluation: PositionEval, toMove: Color): number {
  const cp = rawCp(evaluation);
  return toMove === "white" ? cp : -cp;
}

/** Convierte centipeones desde blancas a probabilidad de victoria (0..100). */
export function whiteWinPercent(cp: number): number {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Probabilidad de victoria (0..100) desde la perspectiva de un color. */
export function winPercentFor(cpWhite: number, color: Color): number {
  return color === "white" ? whiteWinPercent(cpWhite) : 100 - whiteWinPercent(cpWhite);
}
