import { z } from "zod";

export const providerIds = ["deepseek", "openai", "anthropic", "google"] as const;
export const reasoningLevels = ["low", "medium", "high"] as const;

/** Las variables vacías en `.env` llegan como string vacío: se tratan como ausentes. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

export const envSchema = z.object({
  NODE_ENV: z.string().optional(),
  PORT: optional(z.coerce.number().int().positive()),
  DATABASE_URL: optional(z.string().min(1)),
  WEB_ORIGIN: optional(z.string()),
  COACH_PROVIDER: optional(z.enum(providerIds)),
  COACH_MODEL: optional(z.string().min(1)),
  COACH_REASONING: optional(z.enum(reasoningLevels)),
  COACH_API_KEY: optional(z.string().min(1)),
  GITHUB_CLIENT_ID: optional(z.string().min(1)),
  GITHUB_CLIENT_SECRET: optional(z.string().min(1)),
  GITHUB_CALLBACK_URL: optional(z.string().url()),
});

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return envSchema.parse(env);
}
