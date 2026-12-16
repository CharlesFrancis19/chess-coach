import type { Color, Phase } from "../model/index.js";
import type { GameReport } from "../report/index.js";

export interface CoachClaim {
  id: string;
  text: string;
  /** Jugadas (0-based) del reporte que sostienen la afirmación. */
  plies: number[];
}

export interface CoachAnswer {
  summary: string;
  claims: CoachClaim[];
  drill?: { theme: string; why: string };
}

export interface CitationCheck {
  ok: boolean;
  /** Citas que no corresponden a ninguna jugada del reporte. */
  invalidPlies: number[];
  /** Afirmaciones sin ninguna jugada citada. */
  claimsWithoutEvidence: string[];
  /** Jugadas válidas del reporte, ordenadas. */
  validPlies: number[];
}

export type PromptLanguage = "es" | "en";

export interface CoachHistoryEntry {
  role: "user" | "coach";
  text: string;
}

export interface EvidenceMistake {
  ply: number;
  moveNumber: number;
  san: string;
  phase: Phase;
  evalBeforeCp: number;
  evalAfterCp: number;
  cpLoss: number;
  classification: string;
  bestLineSan: string[];
}

export interface CoachEvidence {
  language: PromptLanguage;
  game: { result: string; plies: number; playerColor?: Color };
  mistakes: EvidenceMistake[];
  weaknesses: { id: string; label: string; plies: number[]; count: number }[];
  /** Únicas jugadas que el modelo puede citar. */
  allowedPlies: number[];
  /** Turnos previos de la conversación, ya recortados. */
  history?: CoachHistoryEntry[];
  question?: string;
}

export interface BuildEvidenceInput {
  report: GameReport;
  plies: number[];
  language?: PromptLanguage;
  playerColor?: Color;
  question?: string;
  history?: CoachHistoryEntry[];
  /** Máximo de errores incluidos, ordenados por pérdida. */
  maxMistakes?: number;
}

export interface CoachPrompt {
  system: string;
  user: string;
  evidence: CoachEvidence;
}
