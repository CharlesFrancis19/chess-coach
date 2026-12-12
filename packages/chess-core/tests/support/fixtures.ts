import { parseGame } from "../../src/notation/parse-pgn.js";
import type { PositionEval } from "../../src/model/index.js";
import type { GameReport, PlyAnalysis } from "../../src/report/types.js";

/** PGN corto y terminado en mate. 7 plies. */
export const SCHOLARS_MATE = `[Event "Test"]
[White "Blancas"]
[Black "Negras"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;

/**
 * Construye evaluaciones indexadas por FEN a partir de una lista de
 * centipeones en perspectiva de blancas, una por posición (plies + 1).
 */
export function evalsFromWhiteCp(
  pgn: string,
  whiteCp: number[],
  options: { bestUci?: Record<number, string>; mate?: Record<number, number> } = {},
): Record<string, PositionEval> {
  const { plies } = parseGame(pgn);
  const positions = [plies[0]?.fenBefore, ...plies.map((ply) => ply.fenAfter)];
  if (positions.length !== whiteCp.length) {
    throw new Error(`Se esperaban ${positions.length} evaluaciones, llegaron ${whiteCp.length}`);
  }

  const evals: Record<string, PositionEval> = {};

  positions.forEach((fen, index) => {
    if (!fen) {
      throw new Error(`Falta el FEN de la posición ${index}`);
    }
    const previous = plies[index - 1];
    const turn = previous ? (previous.color === "white" ? "black" : "white") : "white";
    const cpWhite = whiteCp[index] ?? 0;
    const evaluation: PositionEval = {
      cp: turn === "white" ? cpWhite : -cpWhite,
    };
    const best = options.bestUci?.[index];
    if (best !== undefined) {
      evaluation.bestUci = best;
    }
    const mate = options.mate?.[index];
    if (mate !== undefined) {
      evaluation.mate = mate;
    }
    evals[fen] = evaluation;
  });

  return evals;
}

/** PlyAnalysis mínimo para probar agregaciones sin parsear un PGN. */
export function analysis({
  ply,
  ...overrides
}: Partial<PlyAnalysis> & { ply: number }): PlyAnalysis {
  return {
    ply,
    moveNumber: Math.floor(ply / 2) + 1,
    color: ply % 2 === 0 ? "white" : "black",
    san: "e4",
    uci: "e2e4",
    fenBefore: "before",
    fenAfter: "after",
    phase: "middlegame",
    evalBefore: 0,
    evalAfter: 0,
    cpLoss: 0,
    classification: "good",
    bestLineSan: [],
    ...overrides,
  };
}

/** Reporte de cuatro jugadas usado por los tests del coach. */
export function sampleReport(): GameReport {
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
