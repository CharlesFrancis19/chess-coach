import { describe, expect, it } from "vitest";

import { computeWeaknesses } from "../../src/report/weaknesses.js";
import { analysis } from "../support/fixtures.js";

describe("computeWeaknesses", () => {
  it("agrupa por severidad y fase, y ordena por cantidad", () => {
    const tags = computeWeaknesses([
      analysis({ ply: 0, phase: "middlegame", classification: "blunder" }),
      analysis({ ply: 1, phase: "middlegame", classification: "blunder" }),
      analysis({ ply: 2, phase: "endgame", classification: "mistake" }),
      analysis({ ply: 3, phase: "opening", classification: "inaccuracy" }),
    ]);

    expect(tags[0]?.id).toBe("blunders-middlegame");
    expect(tags[0]?.count).toBe(2);
    expect(tags[0]?.plies).toEqual([0, 1]);
    expect(tags.some((tag) => tag.id === "mistakes-endgame")).toBe(true);
    expect(tags.some((tag) => tag.id === "inaccuracies-opening")).toBe(false);
  });

  it("detecta un mate no encontrado", () => {
    const tags = computeWeaknesses([
      analysis({ ply: 4, phase: "endgame", classification: "blunder", mateBefore: 2 }),
    ]);

    expect(tags.some((tag) => tag.id === "missed-mate")).toBe(true);
  });

  it("devuelve vacío sin errores", () => {
    expect(computeWeaknesses([analysis({ ply: 0, classification: "good" })])).toEqual([]);
  });
});
