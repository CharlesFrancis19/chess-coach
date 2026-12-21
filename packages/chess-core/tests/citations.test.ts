import { describe, expect, it } from "vitest";

import { countCitations, validateCitations, type CoachAnswer } from "../src/citations.js";
import type { GameReport } from "../src/types.js";
import { analysis } from "./helpers.js";

function report(): GameReport {
  return {
    version: 1,
    engine: { name: "stockfish", version: "19.0.2", depth: 16 },
    game: { headers: {}, result: "*", plies: 3 },
    plies: [
      analysis({ ply: 0 }),
      analysis({ ply: 1, cpLoss: 300, classification: "blunder" }),
      analysis({ ply: 2 }),
    ],
    metrics: {
      white: { accuracy: 90, acpl: 10, moves: 2 },
      black: { accuracy: 70, acpl: 40, moves: 1 },
    },
    weaknesses: [],
    generatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("validateCitations", () => {
  it("acepta afirmaciones ancladas a jugadas existentes", () => {
    const answer: CoachAnswer = {
      summary: "Perdiste material en el medio juego.",
      claims: [
        { id: "c1", text: "La jugada 2 fue un error grave.", plies: [1] },
        { id: "c2", text: "El resto estuvo bien.", plies: [0, 2] },
      ],
    };

    const check = validateCitations(answer, report());
    expect(check.ok).toBe(true);
    expect(check.invalidPlies).toEqual([]);
    expect(check.claimsWithoutEvidence).toEqual([]);
    expect(check.validPlies).toEqual([0, 1, 2]);
  });

  it("detecta citas que no existen en el reporte", () => {
    const answer: CoachAnswer = {
      summary: "Invento.",
      claims: [{ id: "c1", text: "La jugada 42 fue clave.", plies: [42] }],
    };

    const check = validateCitations(answer, report());
    expect(check.ok).toBe(false);
    expect(check.invalidPlies).toEqual([42]);
  });

  it("marca afirmaciones sin evidencia", () => {
    const answer: CoachAnswer = {
      summary: "Sin respaldo.",
      claims: [{ id: "c1", text: "Sos malo en finales.", plies: [] }],
    };

    const check = validateCitations(answer, report());
    expect(check.ok).toBe(false);
    expect(check.claimsWithoutEvidence).toEqual(["c1"]);
  });

  it("deduplica y ordena las citas inválidas", () => {
    const answer: CoachAnswer = {
      summary: "Varias.",
      claims: [{ id: "c1", text: "x", plies: [9, 3, 9] }],
    };

    expect(validateCitations(answer, report()).invalidPlies).toEqual([3, 9]);
  });
});

describe("countCitations", () => {
  it("cuenta totales y jugadas distintas", () => {
    const answer: CoachAnswer = {
      summary: "x",
      claims: [
        { id: "c1", text: "x", plies: [1, 1] },
        { id: "c2", text: "x", plies: [2] },
      ],
    };

    expect(countCitations(answer)).toEqual({ total: 3, distinctPlies: 2 });
  });
});
