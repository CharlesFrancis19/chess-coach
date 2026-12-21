import type { FastifyPluginAsync, FastifyRequest } from "fastify";

import { coachRequestSchema } from "./schema.js";
import { runCoach } from "./service.js";
import type { CoachGenerator } from "./generate.js";
import type { ProviderId, Reasoning } from "../../providers/registry.js";

export interface CoachRoutesOptions {
  env: NodeJS.ProcessEnv;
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
  app.post("/api/coach", async (request, reply) => {
    const parsed = coachRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "Solicitud inválida",
        issues: parsed.error.issues.map((issue) => issue.message),
      });
    }

    const body = parsed.data;
    const envMode = Boolean(options.env.COACH_API_KEY);

    let provider = body.provider as ProviderId;
    let model = body.model;
    let reasoning = body.reasoning as Reasoning;
    let apiKey: string;

    if (envMode) {
      provider = (options.env.COACH_PROVIDER as ProviderId | undefined) ?? "deepseek";
      model =
        options.env.COACH_MODEL ?? (provider === "deepseek" ? "deepseek-v4-flash" : body.model);
      reasoning = (options.env.COACH_REASONING as Reasoning | undefined) ?? "medium";
      apiKey = options.env.COACH_API_KEY ?? "";

      if (body.provider !== provider) {
        return reply.status(400).send({
          error: `El servidor está configurado para ${provider}`,
        });
      }
    } else {
      apiKey = headerValue(request, "x-coach-key") ?? "";
      if (apiKey.length < 10) {
        return reply.status(401).send({
          error: "Falta la API key. Enviá el header x-coach-key.",
        });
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

      return reply.send({
        ...result,
        provider,
        model,
        reasoning,
      });
    } catch (cause) {
      request.log.error({ err: cause }, "coach generation failed");
      return reply.status(502).send({
        error: "El proveedor no pudo responder. Revisá la key y el modelo.",
      });
    }
  });
};
