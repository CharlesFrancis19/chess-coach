import { EvidenceError } from "../shared/errors.js";
import type { BuildEvidenceInput, CoachEvidence } from "./types.js";

/**
 * Recorta el reporte a la evidencia que verá el modelo: solo las jugadas
 * pedidas, ordenadas por pérdida y con un máximo. Nunca incluye el PGN.
 */
export function buildEvidence(input: BuildEvidenceInput): CoachEvidence {
  const language = input.language ?? "es";
  const max = input.maxMistakes ?? 3;
  const byPly = new Map(input.report.plies.map((ply) => [ply.ply, ply]));

  const selected = input.plies.map((ply) => {
    const analysis = byPly.get(ply);
    if (!analysis) {
      throw new EvidenceError(`La jugada ${ply} no existe en el reporte`);
    }
    return analysis;
  });

  const mistakes = [...selected]
    .sort((left, right) => right.cpLoss - left.cpLoss)
    .slice(0, max)
    .map((analysis) => ({
      ply: analysis.ply,
      moveNumber: analysis.moveNumber,
      san: analysis.san,
      phase: analysis.phase,
      evalBeforeCp: analysis.evalBefore,
      evalAfterCp: analysis.evalAfter,
      cpLoss: analysis.cpLoss,
      classification: analysis.classification,
      bestLineSan: analysis.bestLineSan,
    }));

  const allowed = new Set<number>(mistakes.map((mistake) => mistake.ply));
  const weaknesses = input.report.weaknesses
    .map((tag) => {
      const plies = tag.plies.filter((ply) => allowed.has(ply));
      return { id: tag.id, label: tag.label, plies, count: plies.length };
    })
    .filter((tag) => tag.plies.length > 0);

  const evidence: CoachEvidence = {
    language,
    game: {
      result: input.report.game.result,
      plies: input.report.game.plies,
    },
    mistakes,
    weaknesses,
    allowedPlies: [...allowed].sort((left, right) => left - right),
  };

  if (input.playerColor !== undefined) {
    evidence.game.playerColor = input.playerColor;
  }
  if (input.question !== undefined) {
    evidence.question = input.question;
  }
  if (input.history && input.history.length > 0) {
    evidence.history = input.history.slice(-8).map((entry) => ({
      role: entry.role,
      text: entry.text.slice(0, 900),
    }));
  }

  return evidence;
}
