import type { Color } from "../model/index.js";
import { winPercentFor } from "./normalize.js";

/**
 * Precisión a partir de la pérdida media de probabilidad de victoria.
 * La curva está aislada para poder calibrarla sin tocar el resto del dominio.
 */
export function accuracyFromWinLoss(averageLoss: number): number {
  if (!Number.isFinite(averageLoss) || averageLoss <= 0) {
    return 100;
  }
  const value = 103.1668 * Math.exp(-0.04354 * averageLoss) - 3.1669;
  return Math.max(0, Math.min(100, value));
}

/**
 * Pérdida de probabilidad de victoria de una jugada, desde la perspectiva
 * del que movió. Devuelve 0 si la evaluación mejoró.
 */
export function winLoss(input: {
  evalBeforeCpWhite: number;
  evalAfterCpWhite: number;
  mover: Color;
}): number {
  const before = winPercentFor(input.evalBeforeCpWhite, input.mover);
  const after = winPercentFor(input.evalAfterCpWhite, input.mover);
  return Math.max(0, before - after);
}
