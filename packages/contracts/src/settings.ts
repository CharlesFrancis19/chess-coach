import { z } from "zod";

import { providerIdSchema, reasoningLevelSchema } from "./providers.js";

export const DEFAULT_COACH_SETTINGS = {
  provider: "deepseek",
  model: "deepseek-v4-flash",
  reasoning: "medium",
} as const;

export const coachSettingsSchema = z.object({
  provider: providerIdSchema,
  model: z.string().min(1).max(80),
  reasoning: reasoningLevelSchema,
});

export const settingsResponseSchema = z.object({
  settings: coachSettingsSchema,
});

export type CoachSettings = z.infer<typeof coachSettingsSchema>;
export type SettingsResponse = z.infer<typeof settingsResponseSchema>;
