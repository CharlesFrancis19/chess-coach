import { createAnthropic } from "@ai-sdk/anthropic";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { createGoogle } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

import type { ProviderId, Reasoning } from "./registry.js";

/** Crea el modelo del proveedor con la key del usuario. */
export function createLanguageModel(
  provider: ProviderId,
  model: string,
  apiKey: string,
): LanguageModel {
  switch (provider) {
    case "deepseek":
      return createDeepSeek({ apiKey })(model);
    case "openai":
      return createOpenAI({ apiKey })(model);
    case "anthropic":
      return createAnthropic({ apiKey })(model);
    case "google":
      return createGoogle({ apiKey })(model);
  }
}

/**
 * Opciones específicas por proveedor. Google se resuelve por elección de modelo
 * (Flash/Pro) para no depender de una opción que cambia entre versiones.
 */
export function providerOptionsFor(
  provider: ProviderId,
  reasoning: Reasoning,
): Record<string, Record<string, unknown>> {
  switch (provider) {
    case "deepseek":
      return reasoning === "low"
        ? { deepseek: { thinking: { type: "disabled" } } }
        : {
            deepseek: {
              thinking: { type: "enabled" },
              reasoningEffort: reasoning === "high" ? "high" : "low",
            },
          };
    case "openai":
      return { openai: { reasoningEffort: reasoning } };
    case "anthropic":
      return reasoning === "low"
        ? {}
        : {
            anthropic: {
              thinking: { type: "enabled", budgetTokens: reasoning === "high" ? 8000 : 3000 },
            },
          };
    case "google":
      return {};
  }
}
