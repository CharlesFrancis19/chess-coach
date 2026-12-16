import {
  PROVIDER_IDS,
  REASONING_LEVELS,
  type ProviderId,
  type Reasoning,
} from "@hearty22/chess-contracts";
import { z } from "zod";

export const providerIds = PROVIDER_IDS;
export const reasoningLevels = REASONING_LEVELS;

export interface GithubConfig {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
}

export interface AppConfig {
  nodeEnv: string;
  isProduction: boolean;
  port: number | undefined;
  databaseUrl: string | undefined;
  webOrigins: string[];
  trustProxy: boolean | string;
  coach: {
    mode: "env" | "byok";
    provider: ProviderId;
    model: string | undefined;
    reasoning: Reasoning;
    apiKey: string | undefined;
  };
  github: GithubConfig | null;
}

/** Las variables vacías en `.env` llegan como string vacío: se tratan como ausentes. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

export const envSchema = z
  .object({
    NODE_ENV: optional(z.string().min(1)),
    PORT: optional(z.coerce.number().int().positive()),
    DATABASE_URL: optional(z.string().min(1)),
    WEB_ORIGIN: optional(z.string()),
    TRUST_PROXY: optional(z.string().min(1)),
    COACH_PROVIDER: optional(z.enum(PROVIDER_IDS)),
    COACH_MODEL: optional(z.string().min(1)),
    COACH_REASONING: optional(z.enum(REASONING_LEVELS)),
    COACH_API_KEY: optional(z.string().min(1)),
    GITHUB_CLIENT_ID: optional(z.string().min(1)),
    GITHUB_CLIENT_SECRET: optional(z.string().min(1)),
    GITHUB_CALLBACK_URL: optional(z.url()),
  })
  .superRefine((env, context) => {
    const githubParts = [
      env.GITHUB_CLIENT_ID,
      env.GITHUB_CLIENT_SECRET,
      env.GITHUB_CALLBACK_URL,
    ].filter(Boolean);
    if (githubParts.length > 0 && githubParts.length < 3) {
      context.addIssue({
        code: "custom",
        path: ["GITHUB_CLIENT_ID"],
        message:
          "GitHub OAuth requiere GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET y GITHUB_CALLBACK_URL",
      });
    }

    if (env.NODE_ENV === "production" && !env.WEB_ORIGIN?.trim()) {
      context.addIssue({
        code: "custom",
        path: ["WEB_ORIGIN"],
        message: "WEB_ORIGIN es obligatoria en producción",
      });
    }
  });

export type ParsedEnv = z.infer<typeof envSchema>;

function parseOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * En producción se confía en el proxy de la plataforma (Vercel/nginx) por
 * defecto. Se puede desactivar con `false` o restringir a IPs/CIDR concretas.
 */
function parseTrustProxy(value: string | undefined, isProduction: boolean): boolean | string {
  if (value === undefined) {
    return isProduction;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  if (/^[0-9a-f:./,\s-]+$/.test(normalized)) {
    return value.trim();
  }
  throw new Error(`TRUST_PROXY inválido: ${value}`);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  const isProduction = parsed.NODE_ENV === "production";
  const github =
    parsed.GITHUB_CLIENT_ID && parsed.GITHUB_CLIENT_SECRET && parsed.GITHUB_CALLBACK_URL
      ? {
          clientId: parsed.GITHUB_CLIENT_ID,
          clientSecret: parsed.GITHUB_CLIENT_SECRET,
          callbackUrl: parsed.GITHUB_CALLBACK_URL,
        }
      : null;

  return {
    nodeEnv: parsed.NODE_ENV ?? "development",
    isProduction,
    port: parsed.PORT,
    databaseUrl: parsed.DATABASE_URL,
    webOrigins: parseOrigins(parsed.WEB_ORIGIN),
    trustProxy: parseTrustProxy(parsed.TRUST_PROXY, isProduction),
    coach: {
      mode: parsed.COACH_API_KEY ? "env" : "byok",
      provider: parsed.COACH_PROVIDER ?? "deepseek",
      model: parsed.COACH_MODEL,
      reasoning: parsed.COACH_REASONING ?? "medium",
      apiKey: parsed.COACH_API_KEY,
    },
    github,
  };
}
