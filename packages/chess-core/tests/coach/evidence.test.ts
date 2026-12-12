import { describe, expect, it } from "vitest";

import { buildEvidence } from "../../src/coach/evidence.js";
import { EvidenceError } from "../../src/shared/errors.js";
import { sampleReport } from "../support/fixtures.js";

describe("buildEvidence", () => {
  it("ordena por pérdida y recorta al máximo", () => {
    const evidence = buildEvidence({
      report: sampleReport(),
      plies: [0, 1, 2, 3],
      maxMistakes: 2,
    });

    expect(evidence.mistakes.map((mistake) => mistake.ply)).toEqual([1, 2]);
    expect(evidence.allowedPlies).toEqual([1, 2]);
  });

  it("solo incluye debilidades con evidencia seleccionada", () => {
    const evidence = buildEvidence({ report: sampleReport(), plies: [1], maxMistakes: 3 });

    expect(evidence.weaknesses).toHaveLength(1);
    expect(evidence.weaknesses[0]?.id).toBe("blunders-middlegame");
  });

  it("rechaza jugadas que no existen en el reporte", () => {
    expect(() => buildEvidence({ report: sampleReport(), plies: [99] })).toThrow(EvidenceError);
  });

  it("expone el código de error de evidencia", () => {
    expect.assertions(1);
    try {
      buildEvidence({ report: sampleReport(), plies: [99] });
    } catch (error) {
      expect(error).toMatchObject({ code: "EVIDENCE_INVALID" });
    }
  });

  it("incluye la pregunta y el color del jugador si se pasan", () => {
    const evidence = buildEvidence({
      report: sampleReport(),
      plies: [1],
      playerColor: "black",
      question: "¿Por qué era mejor el caballo?",
    });

    expect(evidence.game.playerColor).toBe("black");
    expect(evidence.question).toContain("caballo");
  });
});

describe("buildEvidence con historial", () => {
  it("recorta el historial a los últimos turnos y omite los vacíos", () => {
    const history = Array.from({ length: 10 }, (_, index) => ({
      role: index % 2 === 0 ? ("user" as const) : ("coach" as const),
      text: `turno ${index}`,
    }));
    const evidence = buildEvidence({ report: sampleReport(), plies: [1], history });

    expect(evidence.history).toHaveLength(8);
    expect(evidence.history?.[0]?.text).toBe("turno 2");
    expect(evidence.history?.[7]?.text).toBe("turno 9");
  });
});
