import { coachRequestSchema, coachResponseSchema } from "@hearty22/chess-contracts";
import { DomainError } from "@hearty22/chess-core";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";

import type { AppConfig } from "../../config.js";
import { HttpError } from "../../http/errors.js";
import { parseInput } from "../../http/validation.js";
import type { ProviderId, Reasoning } from "../../providers/registry.js";
import type { CoachGenerator } from "./generate.js";
import { runCoach } from "./service.js";

export interface CoachRoutesOptions {
  config: AppConfig;
  generate: CoachGenerator;
}

function headerValue(request: FastifyRequest, name: string): string | undefined {
  const value = request.headers[name];
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

export const coachRoutes: FastifyPluginAsync<CoachRoutesOptions> = async (app, options) => {
  const { config } = options;

  app.post("/api/coach", async (request, reply) => {
    const body = parseInput(coachRequestSchema, request.body, "Solicitud inválida");

    let provider: ProviderId;
    let model: string;
    let reasoning: Reasoning;
    let apiKey: string;

    if (config.coach.mode === "env") {
      provider = config.coach.provider;
      model = config.coach.model ?? (provider === "deepseek" ? "deepseek-v4-flash" : body.model);
      reasoning = config.coach.reasoning;
      apiKey = config.coach.apiKey ?? "";

      if (body.provider !== provider) {
        throw new HttpError(400, `El servidor está configurado para ${provider}`);
      }
    } else {
      provider = body.provider;
      model = body.model;
      reasoning = body.reasoning;
      apiKey = headerValue(request, "x-coach-key") ?? "";
      if (apiKey.length < 10) {
        throw new HttpError(401, "Falta la API key. Enviá el header x-coach-key.");
      }
    }

    try {
      const result = await runCoach({
        report: body.report,
        plies: body.plies,
        ...(body.question ? { question: body.question } : {}),
        ...(body.history ? { history: body.history } : {}),
        language: body.language,
        provider,
        model,
        reasoning,
        apiKey,
        generate: options.generate,
      });

      return reply.send(
        coachResponseSchema.parse({
          ...result,
          provider,
          model,
          reasoning,
        }),
      );
    } catch (cause) {
      if (cause instanceof DomainError) {
        throw new HttpError(400, cause.message);
      }
      request.log.error({ err: cause }, "coach generation failed");
      throw new HttpError(502, "El proveedor no pudo responder. Revisá la key y el modelo.");
    }
  });
};
