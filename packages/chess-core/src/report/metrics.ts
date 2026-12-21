import { accuracyFromWinLoss, winLoss } from "../evaluation/index.js";
import type { Color } from "../model/index.js";
import { round } from "../shared/index.js";
import type { AccuracyMetrics, PlyAnalysis } from "./types.js";

/** Precisión y pérdida media por color, a partir de las jugadas ya evaluadas. */
export function metricsFor(plies: readonly PlyAnalysis[], color: Color): AccuracyMetrics {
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
