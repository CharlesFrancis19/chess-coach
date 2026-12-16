import { z } from "zod";

export const PROVIDER_IDS = ["deepseek", "openai", "anthropic", "google"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const REASONING_LEVELS = ["low", "medium", "high"] as const;
export type Reasoning = (typeof REASONING_LEVELS)[number];

export const providerIdSchema = z.enum(PROVIDER_IDS);
export const reasoningLevelSchema = z.enum(REASONING_LEVELS);

export const providerModelSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(80),
  recommended: z.boolean().optional(),
});

export const providerDefinitionSchema = z.object({
  id: providerIdSchema,
  label: z.string().min(1).max(80),
  hint: z.string().max(300),
  models: z.array(providerModelSchema).min(1),
  reasoning: z.array(reasoningLevelSchema).min(1),
});

export type ProviderModel = z.infer<typeof providerModelSchema>;
export type ProviderDefinition = z.infer<typeof providerDefinitionSchema>;

export const coachConfigSchema = z.object({
  mode: z.enum(["env", "byok"]),
  providers: z.array(providerDefinitionSchema),
  reasoning: z.array(reasoningLevelSchema),
  auth: z.object({ github: z.boolean() }),
  limits: z.object({
    question: z.number().int().positive(),
    plies: z.number().int().positive(),
    reportPlies: z.number().int().positive(),
  }),
});

export type CoachConfig = z.infer<typeof coachConfigSchema>;
