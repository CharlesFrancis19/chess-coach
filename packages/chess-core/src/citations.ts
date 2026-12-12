import type { GameReport } from "./types.js";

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

/**
 * Verifica que cada afirmación del coach esté anclada a jugadas que existen
 * en el reporte. Es la barrera que convierte una alucinación en un bug medible.
 */
export function validateCitations(answer: CoachAnswer, report: GameReport): CitationCheck {
  const validPlies = report.plies.map((ply) => ply.ply);
  const valid = new Set(validPlies);
  const invalid = new Set<number>();
  const withoutEvidence: string[] = [];

  for (const claim of answer.claims) {
    if (claim.plies.length === 0) {
      withoutEvidence.push(claim.id);
      continue;
    }
    for (const ply of claim.plies) {
      if (!valid.has(ply)) {
        invalid.add(ply);
      }
    }
  }

  const invalidPlies = [...invalid].sort((left, right) => left - right);

  return {
    ok: invalidPlies.length === 0 && withoutEvidence.length === 0,
    invalidPlies,
    claimsWithoutEvidence: withoutEvidence,
    validPlies,
  };
}

/** Cuenta citas para la métrica del set de evaluación. */
export function countCitations(answer: CoachAnswer): { total: number; distinctPlies: number } {
  const plies = new Set<number>();
  let total = 0;
  for (const claim of answer.claims) {
    total += claim.plies.length;
    for (const ply of claim.plies) {
      plies.add(ply);
    }
  }
  return { total, distinctPlies: plies.size };
}
