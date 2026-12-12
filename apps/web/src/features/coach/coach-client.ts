import type { CitationCheck, CoachAnswer, GameReport } from "@hearty22/chess-core";

export const API_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:3001").replace(/\/$/, "");

export interface CoachModel {
  id: string;
  label: string;
  recommended?: boolean;
}

export interface CoachProvider {
  id: string;
  label: string;
  hint: string;
  models: CoachModel[];
  reasoning: string[];
}

export interface CoachConfig {
  mode: "env" | "byok";
  providers: CoachProvider[];
  limits: { question: number; plies: number; reportPlies: number };
}

export interface CoachResponse {
  answer: CoachAnswer;
  check: CitationCheck;
  retried: boolean;
  provider: string;
  model: string;
  reasoning: string;
}

export async function fetchCoachConfig(signal?: AbortSignal): Promise<CoachConfig> {
  const response = await fetch(`${API_URL}/api/config`, { signal });
  if (!response.ok) {
    throw new Error("No se pudo leer la configuración del coach");
  }
  return (await response.json()) as CoachConfig;
}

export async function askCoach(input: {
  apiKey: string;
  provider: string;
  model: string;
  reasoning: string;
  report: GameReport;
  plies: number[];
  question?: string;
  signal?: AbortSignal;
}): Promise<CoachResponse> {
  const response = await fetch(`${API_URL}/api/coach`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(input.apiKey ? { "x-coach-key": input.apiKey } : {}),
    },
    body: JSON.stringify({
      provider: input.provider,
      model: input.model,
      reasoning: input.reasoning,
      report: input.report,
      plies: input.plies,
      language: "es",
      ...(input.question ? { question: input.question } : {}),
    }),
    ...(input.signal ? { signal: input.signal } : {}),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? `El coach respondió ${response.status}`);
  }

  return (await response.json()) as CoachResponse;
}
