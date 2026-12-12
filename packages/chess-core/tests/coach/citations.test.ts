import { describe, expect, it } from "vitest";

import { countCitations, validateCitations } from "../../src/coach/citations.js";
import type { CoachAnswer } from "../../src/coach/types.js";
import { sampleReport } from "../support/fixtures.js";

describe("validateCitations", () => {
  it("acepta afirmaciones ancladas a jugadas existentes", () => {
    const answer: CoachAnswer = {
      summary: "Perdiste material en el medio juego.",
      claims: [
        { id: "c1", text: "La jugada 2 fue un error grave.", plies: [1] },
        { id: "c2", text: "El resto estuvo bien.", plies: [0, 2] },
      ],
    };

    const check = validateCitations(answer, sampleReport());
    expect(check.ok).toBe(true);
    expect(check.invalidPlies).toEqual([]);
    expect(check.claimsWithoutEvidence).toEqual([]);
    expect(check.validPlies).toEqual([0, 1, 2, 3]);
  });

  it("detecta citas que no existen en el reporte", () => {
    const answer: CoachAnswer = {
      summary: "Invento.",
      claims: [{ id: "c1", text: "La jugada 42 fue clave.", plies: [42] }],
    };

    const check = validateCitations(answer, sampleReport());
    expect(check.ok).toBe(false);
    expect(check.invalidPlies).toEqual([42]);
  });

  it("marca afirmaciones sin evidencia", () => {
    const answer: CoachAnswer = {
      summary: "Sin respaldo.",
      claims: [{ id: "c1", text: "Sos malo en finales.", plies: [] }],
    };

    const check = validateCitations(answer, sampleReport());
    expect(check.ok).toBe(false);
    expect(check.claimsWithoutEvidence).toEqual(["c1"]);
  });

  it("deduplica y ordena las citas inválidas", () => {
    const answer: CoachAnswer = {
      summary: "Varias.",
      claims: [{ id: "c1", text: "x", plies: [99, 42, 99] }],
    };

    expect(validateCitations(answer, sampleReport()).invalidPlies).toEqual([42, 99]);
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
