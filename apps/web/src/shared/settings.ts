import type { Color } from "@hearty22/chess-core";

export interface GameSettings {
  levelId: string;
  timeControlId: string;
  playerColor: Color;
}

export const DEFAULT_SETTINGS: GameSettings = {
  levelId: "casual",
  timeControlId: "5+0",
  playerColor: "white",
};

export interface TimeControlOption {
  id: string;
  label: string;
  initialMs: number;
  incrementMs: number;
}

export const TIME_CONTROLS: readonly TimeControlOption[] = [
  { id: "3+0", label: "3 min", initialMs: 180_000, incrementMs: 0 },
  { id: "5+0", label: "5 min", initialMs: 300_000, incrementMs: 0 },
  { id: "10+0", label: "10 min", initialMs: 600_000, incrementMs: 0 },
  { id: "unlimited", label: "Sin reloj", initialMs: 0, incrementMs: 0 },
];

export function getTimeControl(id: string): TimeControlOption {
  return TIME_CONTROLS.find((control) => control.id === id) ?? TIME_CONTROLS[1]!;
}
