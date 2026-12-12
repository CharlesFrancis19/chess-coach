import type { Color } from "../model/index.js";

export interface TimeControl {
  initialMs: number;
  incrementMs: number;
}

/**
 * Reloj de una partida. `running` indica el lado cuyo tiempo corre y
 * `lastTickAt` el instante del último cómputo. El tiempo se deriva de
 * timestamps, nunca de acumular ticks.
 */
export interface ClockState {
  whiteMs: number;
  blackMs: number;
  incrementMs: number;
  running: Color | null;
  lastTickAt: number | null;
  flagged: Color | null;
}
