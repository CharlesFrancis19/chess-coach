export const PROVIDER_IDS = ["deepseek", "openai", "anthropic", "google"] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const REASONING_LEVELS = ["low", "medium", "high"] as const;
export type Reasoning = (typeof REASONING_LEVELS)[number];

export interface ProviderModel {
  id: string;
  label: string;
  recommended?: boolean;
}

export interface ProviderDefinition {
  id: ProviderId;
  label: string;
  hint: string;
  models: ProviderModel[];
  reasoning: readonly Reasoning[];
}

/**
 * Sugerencias de modelos. La UI permite editar el identificador porque los
 * proveedores renombran modelos seguido; el servidor acepta cualquier string.
 */
export const PROVIDERS: readonly ProviderDefinition[] = [
  {
    id: "deepseek",
    label: "DeepSeek",
    hint: "Rápido y barato. El recomendado para uso diario.",
    models: [
      { id: "deepseek-v4-flash", label: "V4 Flash", recommended: true },
      { id: "deepseek-reasoner", label: "Reasoner" },
      { id: "deepseek-chat", label: "Chat (legacy)" },
    ],
    reasoning: REASONING_LEVELS,
  },
  {
    id: "openai",
    label: "OpenAI",
    hint: "Buena calidad general y razonamiento configurable.",
    models: [
      { id: "gpt-5.1", label: "GPT-5.1", recommended: true },
      { id: "gpt-4.1", label: "GPT-4.1" },
    ],
    reasoning: REASONING_LEVELS,
  },
  {
    id: "anthropic",
    label: "Anthropic",
    hint: "Explicaciones cuidadas; el razonamiento extendido consume más tokens.",
    models: [
      { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", recommended: true },
      { id: "claude-opus-4-1", label: "Claude Opus 4.1" },
    ],
    reasoning: REASONING_LEVELS,
  },
  {
    id: "google",
    label: "Google",
    hint: "Gemini Flash para costo y Pro para profundidad.",
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", recommended: true },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    ],
    reasoning: REASONING_LEVELS,
  },
];

export function isProviderId(value: string): value is ProviderId {
  return (PROVIDER_IDS as readonly string[]).includes(value);
}
