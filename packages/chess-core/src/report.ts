import { accuracyFromWinLoss, round, winLoss } from "./accuracy.js";
import { classify, cpLoss } from "./cpl.js";
import { toWhiteCp } from "./eval.js";
import { parseGame } from "./game.js";
import {
  DEFAULT_THRESHOLDS,
  type AccuracyMetrics,
  type Color,
  type EngineInfo,
  type GameMetrics,
  type GameReport,
  type Phase,
  type PlyAnalysis,
  type PositionEval,
  type ReportConfig,
  type WeaknessTag,
} from "./types.js";

export class MissingEvalError extends Error {
  override name = "MissingEvalError";
}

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

const PHASE_LABEL: Record<Phase, string> = {
  opening: "la apertura",
  middlegame: "el medio juego",
  endgame: "el final",
};

function metricsFor(plies: readonly PlyAnalysis[], color: Color): AccuracyMetrics {
  const own = plies.filter((ply) => ply.color === color);
  if (own.length === 0) {
    return { accuracy: 100, acpl: 0, moves: 0 };
  }

  const totalLoss = own.reduce((total, ply) => total + ply.cpLoss, 0);
  const totalWinLoss = own.reduce(
    (total, ply) =>
      total +
      winLoss({
        evalBeforeCpWhite: ply.evalBefore,
        evalAfterCpWhite: ply.evalAfter,
        mover: ply.color,
      }),
    0,
  );

  return {
    accuracy: round(accuracyFromWinLoss(totalWinLoss / own.length)),
    acpl: round(totalLoss / own.length),
    moves: own.length,
  };
}

/** Agrupa errores en etiquetas con la lista de jugadas que las sostienen. */
export function computeWeaknesses(plies: readonly PlyAnalysis[]): WeaknessTag[] {
  const tags = new Map<string, WeaknessTag>();

  const add = (id: string, label: string, ply: number) => {
    const current = tags.get(id);
    if (current) {
      current.plies.push(ply);
      current.count += 1;
      return;
    }
    tags.set(id, { id, label, plies: [ply], count: 1 });
  };

  for (const ply of plies) {
    if (ply.classification === "blunder") {
      add(`blunders-${ply.phase}`, `Errores graves en ${PHASE_LABEL[ply.phase]}`, ply.ply);
    } else if (ply.classification === "mistake") {
      add(`mistakes-${ply.phase}`, `Errores en ${PHASE_LABEL[ply.phase]}`, ply.ply);
    }

    if (ply.mateBefore !== undefined && ply.mateBefore > 0) {
      add("missed-mate", "Mate disponible no encontrado", ply.ply);
    }
  }

  return [...tags.values()].sort((left, right) => {
    if (right.count !== left.count) {
      return right.count - left.count;
    }
    return left.id.localeCompare(right.id);
  });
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
