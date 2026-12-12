import { describe, expect, it } from "vitest";

import { EvidenceError, buildCoachPrompt, buildEvidence } from "../src/prompt.js";
import type { GameReport } from "../src/types.js";
import { analysis } from "./helpers.js";

function report(): GameReport {
  return {
    version: 1,
    engine: { name: "stockfish", version: "19.0.2", depth: 16 },
    game: { headers: {}, result: "1-0", plies: 4 },
    plies: [
      analysis({ ply: 0, cpLoss: 5, classification: "good" }),
      analysis({ ply: 1, cpLoss: 320, classification: "blunder" }),
      analysis({ ply: 2, cpLoss: 60, classification: "mistake" }),
      analysis({ ply: 3, cpLoss: 25, classification: "inaccuracy" }),
    ],
    metrics: {
      white: { accuracy: 80, acpl: 20, moves: 2 },
      black: { accuracy: 60, acpl: 50, moves: 2 },
    },
    weaknesses: [
      {
        id: "blunders-middlegame",
        label: "Errores graves en el medio juego",
        plies: [1],
        count: 1,
      },
      { id: "mistakes-middlegame", label: "Errores en el medio juego", plies: [2], count: 1 },
    ],
    generatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("buildEvidence", () => {
  it("ordena por pérdida y recorta al máximo", () => {
    const evidence = buildEvidence({ report: report(), plies: [0, 1, 2, 3], maxMistakes: 2 });

    expect(evidence.mistakes.map((mistake) => mistake.ply)).toEqual([1, 2]);
    expect(evidence.allowedPlies).toEqual([1, 2]);
  });

  it("solo incluye debilidades con evidencia seleccionada", () => {
    const evidence = buildEvidence({ report: report(), plies: [1], maxMistakes: 3 });

    expect(evidence.weaknesses).toHaveLength(1);
    expect(evidence.weaknesses[0]?.id).toBe("blunders-middlegame");
  });

  it("rechaza jugadas que no existen en el reporte", () => {
    expect(() => buildEvidence({ report: report(), plies: [99] })).toThrow(EvidenceError);
  });

  it("incluye la pregunta y el color del jugador si se pasan", () => {
    const evidence = buildEvidence({
      report: report(),
      plies: [1],
      playerColor: "black",
      question: "¿Por qué era mejor el caballo?",
    });

    expect(evidence.game.playerColor).toBe("black");
    expect(evidence.question).toContain("caballo");
  });
});

describe("buildCoachPrompt", () => {
  it("devuelve un system con el esquema y un user parseable", () => {
    const prompt = buildCoachPrompt({ report: report(), plies: [1, 2] });

    expect(prompt.system).toContain('"claims"');
    expect(prompt.system).toContain("allowedPlies");
    expect(() => JSON.parse(prompt.user)).not.toThrow();
  });

  it("no filtra el PGN ni jugadas fuera de la evidencia", () => {
    const prompt = buildCoachPrompt({ report: report(), plies: [1] });
    const user = JSON.parse(prompt.user) as { allowedPlies: number[] };

    expect(user.allowedPlies).toEqual([1]);
    expect(prompt.user).not.toContain("1. e4");
    expect(prompt.user).not.toContain("Event");
  });

  it("cambia el idioma del system", () => {
    const es = buildCoachPrompt({ report: report(), plies: [1], language: "es" });
    const en = buildCoachPrompt({ report: report(), plies: [1], language: "en" });

    expect(es.system).toContain("coach de ajedrez");
    expect(en.system).toContain("chess coach");
    expect(es.evidence.language).toBe("es");
    expect(en.evidence.language).toBe("en");
  });
});
