import { analyzeOnce, type Analyzer } from "@hearty22/chess-engine";
import {
  buildReport,
  exportPgn,
  pvToSan,
  terminalEval,
  type EngineInfo,
  type GameReport,
  type GameState,
  type PositionEval,
} from "@hearty22/chess-core";

import { ENGINE_INFO } from "../../shared/engine";
import { evalKey, type CachedEval, type EvalCache } from "../../shared/db";

export interface AnalyzeGameProgress {
  phase: "base" | "deep";
  done: number;
  total: number;
}

export interface AnalyzeGameOptions {
  game: GameState;
  /** PGN original; si falta se exporta desde `game`. */
  pgn?: string;
  analyzer: Analyzer;
  cache: EvalCache;
  depth: number;
  deepDepth: number;
  deepCount: number;
  signal?: AbortSignal;
  onProgress?: (progress: AnalyzeGameProgress) => void;
  now?: Date;
}

const ENGINE_NAME = `${ENGINE_INFO.name}-${ENGINE_INFO.version}`;

function collectFens(game: GameState): string[] {
  if (game.moves.length === 0) {
    return [game.fen];
  }
  const fens = [game.moves[0]!.fenBefore];
  for (const move of game.moves) {
    fens.push(move.fenAfter);
  }
  return [...new Set(fens)];
}

function toPositionEval(
  point: NonNullable<Awaited<ReturnType<typeof analyzeOnce>>>,
  fen: string,
): PositionEval {
  const line = point.lines[0];
  const evaluation: PositionEval = { cp: line?.cp ?? 0 };
  if (line?.mate !== undefined) {
    evaluation.mate = line.mate;
  }
  if (line && line.pvUci.length > 0) {
    evaluation.bestUci = line.pvUci[0];
    evaluation.bestLineSan = pvToSan(fen, line.pvUci);
  }
  return evaluation;
}

function assertNotAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new Error("Análisis cancelado");
  }
}

async function evaluatePosition(
  options: AnalyzeGameOptions,
  fen: string,
  depth: number,
): Promise<PositionEval> {
  const terminal = terminalEval(fen);
  if (terminal) {
    return terminal;
  }

  const key = evalKey(ENGINE_NAME, depth, fen);
  const cached = await options.cache.get(key);
  if (cached) {
    const evaluation: PositionEval = { cp: cached.cp ?? 0 };
    if (cached.mate !== undefined) {
      evaluation.mate = cached.mate;
    }
    if (cached.bestUci !== undefined) {
      evaluation.bestUci = cached.bestUci;
    }
    if (cached.bestLineSan.length > 0) {
      evaluation.bestLineSan = cached.bestLineSan;
    }
    return evaluation;
  }

  const point = await analyzeOnce(options.analyzer, fen, { depth, signal: options.signal });
  if (!point) {
    throw new Error(`El motor no devolvió evaluación para ${fen}`);
  }

  const evaluation = toPositionEval(point, fen);
  const entry: CachedEval = {
    key,
    fen,
    engine: ENGINE_NAME,
    depth,
    bestLineSan: evaluation.bestLineSan ?? [],
    createdAt: new Date().toISOString(),
  };
  if (evaluation.cp !== undefined) {
    entry.cp = evaluation.cp;
  }
  if (evaluation.mate !== undefined) {
    entry.mate = evaluation.mate;
  }
  if (evaluation.bestUci !== undefined) {
    entry.bestUci = evaluation.bestUci;
  }
  await options.cache.set(entry);
  return evaluation;
}

/**
 * Analiza la partida en dos pasadas: una barata en todas las posiciones y una
 * profunda sobre las peores jugadas. Reutiliza la caché por FEN y profundidad.
 */
export async function analyzeGame(options: AnalyzeGameOptions): Promise<GameReport> {
  const pgn = options.pgn ?? exportPgn({ moves: options.game.moves, result: options.game.result });
  const fens = collectFens(options.game);
  const evals = new Map<string, PositionEval>();

  for (let index = 0; index < fens.length; index += 1) {
    assertNotAborted(options.signal);
    const fen = fens[index]!;
    evals.set(fen, await evaluatePosition(options, fen, options.depth));
    options.onProgress?.({ phase: "base", done: index + 1, total: fens.length });
  }

  const baseEngine: EngineInfo = {
    name: ENGINE_INFO.name,
    version: ENGINE_INFO.version,
    depth: options.depth,
  };

  let finalEngine: EngineInfo = baseEngine;

  if (options.deepCount > 0 && options.deepDepth > options.depth) {
    const provisional = buildReport({
      pgn,
      evals: Object.fromEntries(evals),
      engine: baseEngine,
      ...(options.now ? { now: options.now } : {}),
    });

    const worst = [...provisional.plies]
      .filter((ply) => ply.cpLoss > 0)
      .sort((left, right) => right.cpLoss - left.cpLoss)
      .slice(0, options.deepCount);

    const deepFens = [...new Set(worst.flatMap((ply) => [ply.fenBefore, ply.fenAfter]))];

    for (let index = 0; index < deepFens.length; index += 1) {
      assertNotAborted(options.signal);
      const fen = deepFens[index]!;
      evals.set(fen, await evaluatePosition(options, fen, options.deepDepth));
      options.onProgress?.({ phase: "deep", done: index + 1, total: deepFens.length });
    }

    if (deepFens.length > 0) {
      finalEngine = { ...baseEngine, deepDepth: options.deepDepth };
    }
  }

  return buildReport({
    pgn,
    evals: Object.fromEntries(evals),
    engine: finalEngine,
    ...(options.now ? { now: options.now } : {}),
  });
}
