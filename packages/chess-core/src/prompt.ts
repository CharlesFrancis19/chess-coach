import type { Color, GameReport, Phase } from "./types.js";

export type PromptLanguage = "es" | "en";

export interface EvidenceMistake {
  ply: number;
  moveNumber: number;
  san: string;
  phase: Phase;
  evalBeforeCp: number;
  evalAfterCp: number;
  cpLoss: number;
  classification: string;
  bestLineSan: string[];
}

export interface CoachEvidence {
  language: PromptLanguage;
  game: { result: string; plies: number; playerColor?: Color };
  mistakes: EvidenceMistake[];
  weaknesses: { id: string; label: string; plies: number[]; count: number }[];
  /** Únicas jugadas que el modelo puede citar. */
  allowedPlies: number[];
  question?: string;
}

export interface BuildEvidenceInput {
  report: GameReport;
  plies: number[];
  language?: PromptLanguage;
  playerColor?: Color;
  question?: string;
  /** Máximo de errores incluidos, ordenados por pérdida. */
  maxMistakes?: number;
}

export class EvidenceError extends Error {
  override name = "EvidenceError";
}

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
    .map((tag) => ({
      id: tag.id,
      label: tag.label,
      plies: tag.plies.filter((ply) => allowed.has(ply)),
      count: tag.plies.filter((ply) => allowed.has(ply)).length,
    }))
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

  return evidence;
}

export interface CoachPrompt {
  system: string;
  user: string;
  evidence: CoachEvidence;
}

const SYSTEM_ES = `Sos un coach de ajedrez. Recibís evidencia calculada por Stockfish y la explicás.

Reglas obligatorias:
1. Solo podés hablar de las jugadas incluidas en la evidencia. No inventes jugadas, líneas ni evaluaciones.
2. Cada afirmación debe citar al menos una jugada de "allowedPlies" en el campo "plies".
3. No propongas jugadas que no aparezcan en "bestLineSan".
4. Si la evidencia no alcanza para responder, decilo en "summary" y no inventes.
5. Respondé únicamente con un objeto JSON que cumpla este esquema:
{
  "summary": string,
  "claims": [{ "id": string, "text": string, "plies": number[] }],
  "drill": { "theme": string, "why": string }
}
6. Escribí en español rioplatense, claro y directo, sin vueltas.
7. "drill" es opcional; si lo incluís, el tema debe relacionarse con la debilidad observada.`;

const SYSTEM_EN = `You are a chess coach. You receive evidence computed by Stockfish and explain it.

Hard rules:
1. Only talk about the moves included in the evidence. Never invent moves, lines or evaluations.
2. Every claim must cite at least one move from "allowedPlies" in the "plies" field.
3. Do not suggest moves that are not present in "bestLineSan".
4. If the evidence is not enough to answer, say so in "summary" and do not invent.
5. Reply only with a JSON object matching this schema:
{
  "summary": string,
  "claims": [{ "id": string, "text": string, "plies": number[] }],
  "drill": { "theme": string, "why": string }
}
6. Write in plain, direct English.
7. "drill" is optional; if included, its theme must relate to the observed weakness.`;

export function buildCoachPrompt(input: BuildEvidenceInput): CoachPrompt {
  const evidence = buildEvidence(input);
  const system = evidence.language === "en" ? SYSTEM_EN : SYSTEM_ES;
  const user = JSON.stringify(evidence);

  return { system, user, evidence };
}
