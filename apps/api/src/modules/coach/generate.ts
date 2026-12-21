import { generateText, Output } from "ai";

import type { CoachAnswer } from "@hearty22/chess-core";

import { createLanguageModel, providerOptionsFor } from "../../providers/model.js";
import type { ProviderId, Reasoning } from "../../providers/registry.js";
import { coachAnswerSchema } from "./schema.js";

export interface GenerateCoachInput {
  system: string;
  prompt: string;
  provider: ProviderId;
  model: string;
  reasoning: Reasoning;
  apiKey: string;
}

export type CoachGenerator = (input: GenerateCoachInput) => Promise<CoachAnswer>;

/** Generador real: salida estructurada con schema y opciones por proveedor. */
export function createAiGenerator(): CoachGenerator {
  return async (input) => {
    const result = await generateText({
      model: createLanguageModel(input.provider, input.model, input.apiKey),
      output: Output.object({ schema: coachAnswerSchema }),
      system: input.system,
      prompt: input.prompt,
      temperature: 0.2,
      providerOptions: providerOptionsFor(input.provider, input.reasoning) as never,
    });

    return coachAnswerSchema.parse(result.output) as CoachAnswer;
  };
}
