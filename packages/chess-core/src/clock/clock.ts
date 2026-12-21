import type { Color } from "../model/index.js";
import { GameError } from "../shared/errors.js";
import type { ClockState, TimeControl } from "./types.js";

function msFor(clock: ClockState, side: Color): number {
  return side === "white" ? clock.whiteMs : clock.blackMs;
}

function withMs(clock: ClockState, side: Color, ms: number): ClockState {
  return side === "white" ? { ...clock, whiteMs: ms } : { ...clock, blackMs: ms };
}

/** Crea un reloj detenido con el tiempo inicial de ambos lados. */
export function createClock(control: TimeControl): ClockState {
  if (!Number.isFinite(control.initialMs) || control.initialMs <= 0) {
    throw new GameError("INVALID_POSITION", "El tiempo inicial debe ser positivo");
  }
  if (!Number.isFinite(control.incrementMs) || control.incrementMs < 0) {
    throw new GameError("INVALID_POSITION", "El incremento no puede ser negativo");
  }

  return {
    whiteMs: control.initialMs,
    blackMs: control.initialMs,
    incrementMs: control.incrementMs,
    running: null,
    lastTickAt: null,
    flagged: null,
  };
}

/** Descuenta el tiempo transcurrido al lado que corre. */
function settle(clock: ClockState, now: number): ClockState {
  if (clock.running === null || clock.lastTickAt === null) {
    return clock;
  }

  const elapsed = Math.max(0, now - clock.lastTickAt);
  const current = msFor(clock, clock.running);
  const next = Math.max(0, current - elapsed);
  const settled = withMs({ ...clock, lastTickAt: now }, clock.running, next);

  if (next === 0) {
    return { ...settled, running: null, flagged: clock.running };
  }
  return settled;
}

/** Arranca el reloj de un lado. */
export function startClock(clock: ClockState, side: Color, now: number): ClockState {
  const settled = settle(clock, now);
  if (settled.flagged !== null) {
    return settled;
  }
  return { ...settled, running: side, lastTickAt: now };
}

/**
 * Cierra el turno del lado que corría, le suma el incremento y arranca el
 * siguiente. Los timestamps se mantienen en milisegundos.
 */
export function switchTurn(clock: ClockState, next: Color, now: number): ClockState {
  const settled = settle(clock, now);
  if (settled.flagged !== null || settled.running === null) {
    return settled;
  }

  const mover = settled.running;
  const withIncrement = withMs(settled, mover, msFor(settled, mover) + settled.incrementMs);

  return { ...withIncrement, running: next, lastTickAt: now };
}

/** Detiene el reloj descontando lo consumido hasta ahora. */
export function pauseClock(clock: ClockState, now: number): ClockState {
  const settled = settle(clock, now);
  return { ...settled, running: null, lastTickAt: null };
}

/** Milisegundos restantes de un lado, incluyendo el tiempo en curso. */
export function remaining(clock: ClockState, side: Color, now: number): number {
  const stored = msFor(clock, side);
  if (clock.running !== side || clock.lastTickAt === null) {
    return stored;
  }
  const elapsed = Math.max(0, now - clock.lastTickAt);
  return Math.max(0, stored - elapsed);
}

/** Verdadero si el lado se quedó sin tiempo. */
export function isFlagged(clock: ClockState, side: Color, now: number): boolean {
  return remaining(clock, side, now) <= 0;
}
