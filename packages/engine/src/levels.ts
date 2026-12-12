import { EngineError } from "./errors.js";

export type LevelId = "beginner" | "casual" | "club" | "strong";

export interface EngineLevel {
  id: LevelId;
  label: string;
  /** Skill Level de Stockfish, 0..20. */
  skill: number;
  /** Tiempo de búsqueda por jugada, en milisegundos. */
  movetimeMs: number;
}

export const ENGINE_LEVELS: readonly EngineLevel[] = [
  { id: "beginner", label: "Principiante", skill: 2, movetimeMs: 300 },
  { id: "casual", label: "Casual", skill: 6, movetimeMs: 500 },
  { id: "club", label: "Club", skill: 12, movetimeMs: 800 },
  { id: "strong", label: "Fuerte", skill: 18, movetimeMs: 1200 },
];

export const DEFAULT_LEVEL_ID: LevelId = "casual";

export function getLevel(id: string): EngineLevel {
  const level = ENGINE_LEVELS.find((candidate) => candidate.id === id);
  if (!level) {
    throw new EngineError("UNKNOWN_LEVEL", `Nivel desconocido: ${id}`);
  }
  return level;
}

/**
 * Ajusta el tiempo de búsqueda al reloj restante del motor, dejando un margen
 * para no perder por tiempo antes de recibir la jugada.
 */
export function movetimeFor(level: EngineLevel, remainingMs: number): number {
  const margin = 10;
  const available = remainingMs - margin;
  if (available <= 0) {
    return margin;
  }
  return Math.max(margin, Math.min(level.movetimeMs, available));
}
