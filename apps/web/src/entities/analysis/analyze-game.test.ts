import { describe, expect, it } from "vitest";
import { createGame, playSan, type GameState } from "@hearty22/chess-core";
import type { Analyzer, AnalyzeOptions, EvalPoint } from "@hearty22/chess-engine";

import { MemoryEvalCache } from "../../shared/db";
import { analyzeGame, type AnalyzeGameProgress } from "./analyze-game";

class FakeAnalyzer implements Analyzer {
  readonly calls: { fen: string; depth: number }[] = [];

  constructor(private readonly whiteCp: Record<string, number>) {}

  async init(): Promise<void> {}

  async *analyze(fen: string, options: AnalyzeOptions = {}): AsyncIterable<EvalPoint> {
    const depth = options.depth ?? 10;
    this.calls.push({ fen, depth });
    const turn = fen.split(" ")[1];
    const white = this.whiteCp[fen] ?? 0;
    const cp = turn === "w" ? white : -white;
    yield { depth, lines: [{ multipv: 1, cp, pvUci: ["e2e4"] }] };
  }

  async bestMove(): Promise<string> {
    return "e2e4";
  }

  dispose(): void {}
}

const NOW = new Date("2026-01-01T00:00:00.000Z");

function makeGame(): GameState {
  return ["e4", "e5", "Qh5", "Nc6", "Bc4"].reduce(
    (state, san) => playSan(state, san),
    createGame(),
  );
}

function fensOf(game: GameState): string[] {
  return [game.moves[0]!.fenBefore, ...game.moves.map((move) => move.fenAfter)];
}

function evalMap(game: GameState, whiteCp: number[]): Record<string, number> {
  const fens = fensOf(game);
  const map: Record<string, number> = {};
  fens.forEach((fen, index) => {
    map[fen] = whiteCp[index] ?? 0;
  });
  return map;
}

// Blancas mejoran de +0.10 a +4.00 después de la jugada 1 de negras.
const WHITE_CP = [0, 10, 400, 400, 420, 420];

describe("analyzeGame", () => {
  it("arma el reporte con dos pasadas y marca el error", async () => {
    const game = makeGame();
    const analyzer = new FakeAnalyzer(evalMap(game, WHITE_CP));
    const progress: AnalyzeGameProgress[] = [];

    const report = await analyzeGame({
      game,
      analyzer,
      cache: new MemoryEvalCache(),
      depth: 8,
      deepDepth: 12,
      deepCount: 1,
      now: NOW,
      onProgress: (entry) => progress.push(entry),
    });

    expect(report.plies).toHaveLength(5);
    expect(report.plies[1]?.cpLoss).toBe(390);
    expect(report.plies[1]?.classification).toBe("blunder");
    expect(report.engine).toMatchObject({ depth: 8, deepDepth: 12 });
    expect(progress.some((entry) => entry.phase === "base")).toBe(true);
    expect(progress.some((entry) => entry.phase === "deep")).toBe(true);

    const deepCalls = analyzer.calls.filter((call) => call.depth === 12);
    expect(deepCalls).toHaveLength(2);
    expect(deepCalls.map((call) => call.fen).sort()).toEqual(
      [report.plies[1]!.fenBefore, report.plies[1]!.fenAfter].sort(),
    );
  });

  it("reutiliza la caché y no vuelve a llamar al motor", async () => {
    const game = makeGame();
    const cache = new MemoryEvalCache();
    const first = new FakeAnalyzer(evalMap(game, WHITE_CP));

    const report = await analyzeGame({
      game,
      analyzer: first,
      cache,
      depth: 8,
      deepDepth: 12,
      deepCount: 1,
      now: NOW,
    });

    const second = new FakeAnalyzer(evalMap(game, WHITE_CP));
    const cached = await analyzeGame({
      game,
      analyzer: second,
      cache,
      depth: 8,
      deepDepth: 12,
      deepCount: 1,
      now: NOW,
    });

    expect(second.calls).toHaveLength(0);
    expect(cached).toEqual(report);
  });

  it("respeta un AbortSignal ya cancelado", async () => {
    const game = makeGame();
    const analyzer = new FakeAnalyzer(evalMap(game, WHITE_CP));
    const controller = new AbortController();
    controller.abort();

    await expect(
      analyzeGame({
        game,
        analyzer,
        cache: new MemoryEvalCache(),
        depth: 8,
        deepDepth: 12,
        deepCount: 1,
        signal: controller.signal,
      }),
    ).rejects.toThrow("cancelado");
    expect(analyzer.calls).toHaveLength(0);
  });
});
