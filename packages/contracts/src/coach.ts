import { z } from "zod";

import { providerIdSchema, reasoningLevelSchema } from "./providers.js";
import { coachReportSchema } from "./report.js";

export const COACH_LIMITS = {
  question: 500,
  plies: 5,
  reportPlies: 200,
} as const;

export const coachHistoryEntrySchema = z.object({
  role: z.enum(["user", "coach"]),
  text: z.string().min(1).max(1000),
});

export const coachClaimSchema = z.object({
  id: z.string().min(1).max(40),
  text: z.string().min(1).max(800),
  plies: z.array(z.number().int().min(0)).min(1).max(5),
});

export const coachAnswerSchema = z.object({
  summary: z.string().min(1).max(1500),
  claims: z.array(coachClaimSchema).min(1).max(8),
  drill: z
    .object({
      theme: z.string().min(1).max(200),
      why: z.string().min(1).max(800),
    })
    .optional(),
});

export const citationCheckSchema = z.object({
  ok: z.boolean(),
  invalidPlies: z.array(z.number().int()),
  claimsWithoutEvidence: z.array(z.string()),
  validPlies: z.array(z.number().int()),
});

export const coachRequestSchema = z.object({
  provider: providerIdSchema,
  model: z.string().min(1).max(80),
  reasoning: reasoningLevelSchema,
  report: coachReportSchema,
  plies: z.array(z.number().int().min(0)).min(1).max(COACH_LIMITS.plies),
  question: z.string().max(COACH_LIMITS.question).optional(),
  history: z.array(coachHistoryEntrySchema).max(10).optional(),
  language: z.enum(["es", "en"]).default("es"),
});

export const coachResponseSchema = z.object({
  answer: coachAnswerSchema,
  check: citationCheckSchema,
  retried: z.boolean(),
  provider: z.string().min(1).max(32),
  model: z.string().min(1).max(80),
  reasoning: reasoningLevelSchema,
});

export type CoachAnswerContract = z.infer<typeof coachAnswerSchema>;
export type CoachRequest = z.infer<typeof coachRequestSchema>;
export type CoachResponse = z.infer<typeof coachResponseSchema>;
export type CoachHistoryEntry = z.infer<typeof coachHistoryEntrySchema>;
export type CitationCheckContract = z.infer<typeof citationCheckSchema>;
