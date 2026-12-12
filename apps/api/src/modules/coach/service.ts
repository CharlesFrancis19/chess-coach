import {
  buildCoachPrompt,
  validateCitations,
  type CitationCheck,
  type CoachAnswer,
  type GameReport,
} from "@hearty22/chess-core";

import type { CoachHistoryEntry } from "@hearty22/chess-core";

import type { CoachGenerator } from "./generate.js";

export interface CoachServiceInput {
  report: GameReport;
  plies: number[];
  question?: string;
  history?: CoachHistoryEntry[];
  language: "es" | "en";
  provider: "deepseek" | "openai" | "anthropic" | "google";
  model: string;
  reasoning: "low" | "medium" | "high";
  apiKey: string;
  generate: CoachGenerator;
}

export interface CoachServiceResult {
  answer: CoachAnswer;
  check: CitationCheck;
  retried: boolean;
}

/**
 * Genera la respuesta del coach y verifica que cada afirmación cite jugadas del
 * reporte. Si hay citas inválidas, hace un único reintento correctivo.
 */
export async function runCoach(input: CoachServiceInput): Promise<CoachServiceResult> {
  const prompt = buildCoachPrompt({
    report: input.report,
    plies: input.plies,
    language: input.language,
    ...(input.question ? { question: input.question } : {}),
    ...(input.history ? { history: input.history } : {}),
  });

  const base = {
    system: prompt.system,
    provider: input.provider,
    model: input.model,
    reasoning: input.reasoning,
    apiKey: input.apiKey,
  };

  let answer = await input.generate({ ...base, prompt: prompt.user });
  let check = validateCitations(answer, input.report);

  if (check.ok) {
    return { answer, check, retried: false };
  }

  const allowed = prompt.evidence.allowedPlies.join(", ");
  const correction = [
    input.language === "en"
      ? `Your previous answer cited moves that do not exist: ${check.invalidPlies.join(", ") || "none"}.`
      : `Tu respuesta anterior citó jugadas inexistentes: ${check.invalidPlies.join(", ") || "ninguna"}.`,
    input.language === "en"
      ? `You may only cite these moves: ${allowed}. Rewrite the answer following the rules.`
      : `Solo podés citar estas jugadas: ${allowed}. Reescribí la respuesta respetando las reglas.`,
  ].join("\n");

  answer = await input.generate({ ...base, prompt: `${prompt.user}\n\n${correction}` });
  check = validateCitations(answer, input.report);

  return { answer, check, retried: true };
}
