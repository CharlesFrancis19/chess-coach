import { describe, expect, it } from "vitest";

import { MissingEvalError, buildReport, computeWeaknesses } from "../src/report.js";
import type { EngineInfo } from "../src/types.js";
import { SCHOLARS_MATE, analysis, evalsFromWhiteCp } from "./helpers.js";

const ENGINE: EngineInfo = { name: "stockfish", version: "19.0.2", depth: 16 };
const NOW = new Date("2026-01-01T00:00:00.000Z");

// Evaluaciones en perspectiva de blancas, una por posición (7 plies + 1).
const EVALS = [0, 0, 300, 300, 320, 320, 330, 9990];

describe("buildReport", () => {
  it("arma el reporte con jugadas, métricas y debilidades", () => {
    const report = buildReport({
      pgn: SCHOLARS_MATE,
      evals: evalsFromWhiteCp(SCHOLARS_MATE, EVALS),
      engine: ENGINE,
      now: NOW,
    });

    expect(report.version).toBe(1);
    expect(report.engine).toEqual(ENGINE);
    expect(report.plies).toHaveLength(7);
    expect(report.game.result).toBe("1-0");
    expect(report.metrics.white.moves).toBe(4);
    expect(report.metrics.black.moves).toBe(3);
    expect(report.generatedAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("normaliza las evaluaciones a la perspectiva de blancas", () => {
    const report = buildReport({
      pgn: SCHOLARS_MATE,
      evals: evalsFromWhiteCp(SCHOLARS_MATE, EVALS),
      engine: ENGINE,
      now: NOW,
    });

    const black = report.plies[1];
    expect(black?.color).toBe("black");
    expect(black?.evalBefore).toBe(0);
    expect(black?.evalAfter).toBe(300);
  });

  it("clasifica por pérdida de centipeones", () => {
    const report = buildReport({
      pgn: SCHOLARS_MATE,
      evals: evalsFromWhiteCp(SCHOLARS_MATE, EVALS),
      engine: ENGINE,
      now: NOW,
    });

    expect(report.plies[0]?.classification).toBe("good");
    expect(report.plies[1]?.cpLoss).toBe(300);
    expect(report.plies[1]?.classification).toBe("blunder");
    expect(report.plies[3]?.classification).toBe("inaccuracy");
    expect(report.plies[5]?.classification).toBe("good");
  });

  it("marca best cuando la jugada coincide con la del motor", () => {
    const report = buildReport({
      pgn: SCHOLARS_MATE,
      evals: evalsFromWhiteCp(SCHOLARS_MATE, EVALS, { bestUci: { 0: "e2e4" } }),
      engine: ENGINE,
      now: NOW,
    });

    expect(report.plies[0]?.classification).toBe("best");
    expect(report.plies[0]?.bestUci).toBe("e2e4");
  });

  it("es reproducible con las mismas entradas y el mismo reloj", () => {
    const input = {
      pgn: SCHOLARS_MATE,
      evals: evalsFromWhiteCp(SCHOLARS_MATE, EVALS),
      engine: ENGINE,
      now: NOW,
    };

    expect(JSON.stringify(buildReport(input))).toBe(JSON.stringify(buildReport(input)));
  });

  it("falla si falta la evaluación de una posición", () => {
    const evals = evalsFromWhiteCp(SCHOLARS_MATE, EVALS);
    const fens = Object.keys(evals);
    const missing = fens[2];
    if (missing) {
      delete evals[missing];
    }

    expect(() => buildReport({ pgn: SCHOLARS_MATE, evals, engine: ENGINE, now: NOW })).toThrow(
      MissingEvalError,
    );
  });

  it("agrega debilidades con las jugadas que las sostienen", () => {
    const report = buildReport({
      pgn: SCHOLARS_MATE,
      evals: evalsFromWhiteCp(SCHOLARS_MATE, EVALS),
      engine: ENGINE,
      now: NOW,
    });

    const blunders = report.weaknesses.find((tag) => tag.id === "blunders-opening");
    expect(blunders?.count).toBe(1);
    expect(blunders?.plies).toEqual([1]);
  });
});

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
