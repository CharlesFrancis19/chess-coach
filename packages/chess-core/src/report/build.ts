import { classify, cpLoss } from "../evaluation/index.js";
import { toWhiteCp } from "../evaluation/normalize.js";
import {
  DEFAULT_THRESHOLDS,
  type Color,
  type PositionEval,
  type ReportConfig,
} from "../model/index.js";
import { parseGame } from "../notation/parse-pgn.js";
import { MissingEvalError } from "../shared/errors.js";
import { round } from "../shared/math.js";
import { metricsFor } from "./metrics.js";
import type { EngineInfo, GameMetrics, GameReport, PlyAnalysis } from "./types.js";
import { computeWeaknesses } from "./weaknesses.js";

export interface BuildReportInput {
  /** PGN de la partida. Se analiza la primera del texto. */
  pgn: string;
  /** Evaluaciones indexadas por FEN. Debe incluir la posición inicial y la final. */
  evals: Record<string, PositionEval>;
  engine: EngineInfo;
  config?: ReportConfig;
  /** Reloj inyectable para que el reporte sea reproducible en tests. */
  now?: Date;
}

/**
 * Construye el reporte determinístico. Mismas entradas y mismo reloj producen
 * exactamente el mismo JSON.
 */
export function buildReport(input: BuildReportInput): GameReport {
  const config = input.config ?? {};
  const thresholds = config.thresholds ?? DEFAULT_THRESHOLDS;
  const parsed = parseGame(input.pgn, {
    openingPlyLimit: config.openingPlyLimit,
    endgameMaterialLimit: config.endgameMaterialLimit,
  });

  const plies: PlyAnalysis[] = parsed.plies.map((ply) => {
    const before = input.evals[ply.fenBefore];
    const after = input.evals[ply.fenAfter];

    if (!before) {
      throw new MissingEvalError(
        `Falta la evaluación de la posición antes del ply ${ply.ply}: ${ply.fenBefore}`,
      );
    }
    if (!after) {
      throw new MissingEvalError(
        `Falta la evaluación de la posición después del ply ${ply.ply}: ${ply.fenAfter}`,
      );
    }

    const opponent: Color = ply.color === "white" ? "black" : "white";
    const evalBefore = toWhiteCp(before, ply.color);
    const evalAfter = toWhiteCp(after, opponent);
    const loss = cpLoss({
      evalBeforeCpWhite: evalBefore,
      evalAfterCpWhite: evalAfter,
      mover: ply.color,
    });
    const playedBest = before.bestUci !== undefined && before.bestUci === ply.uci;

    const analysis: PlyAnalysis = {
      ...ply,
      evalBefore,
      evalAfter,
      cpLoss: round(loss),
      classification: classify({ loss, playedBest, thresholds }),
      bestLineSan: before.bestLineSan ?? [],
    };
    if (before.bestUci !== undefined) {
      analysis.bestUci = before.bestUci;
    }
    if (before.mate !== undefined) {
      analysis.mateBefore = before.mate;
    }
    return analysis;
  });

  const metrics: GameMetrics = {
    white: metricsFor(plies, "white"),
    black: metricsFor(plies, "black"),
  };

  return {
    version: 1,
    engine: input.engine,
    game: parsed.meta,
    plies,
    metrics,
    weaknesses: computeWeaknesses(plies),
    generatedAt: (input.now ?? new Date()).toISOString(),
  };
}
