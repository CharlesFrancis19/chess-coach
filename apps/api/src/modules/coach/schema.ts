import { z } from "zod";

import type { GameReport } from "@hearty22/chess-core";

export const coachAnswerSchema = z.object({
  summary: z.string().min(1).max(1500),
  claims: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        text: z.string().min(1).max(800),
        plies: z.array(z.number().int().min(0)).min(1).max(5),
      }),
    )
    .min(1)
    .max(8),
  drill: z
    .object({
      theme: z.string().min(1).max(200),
      why: z.string().min(1).max(800),
    })
    .optional(),
});

const reportSchema = z.custom<GameReport>((value) => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as { version?: unknown; plies?: unknown };
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.plies) &&
    candidate.plies.length > 0 &&
    candidate.plies.length <= 200
  );
}, "Reporte inválido");

export const coachRequestSchema = z.object({
  provider: z.enum(["deepseek", "openai", "anthropic", "google"]),
  model: z.string().min(1).max(80),
  reasoning: z.enum(["low", "medium", "high"]),
  report: reportSchema,
  plies: z.array(z.number().int().min(0)).min(1).max(5),
  question: z.string().max(500).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "coach"]),
        text: z.string().min(1).max(1000),
      }),
    )
    .max(10)
    .optional(),
  language: z.enum(["es", "en"]).default("es"),
});

export type CoachRequest = z.infer<typeof coachRequestSchema>;
