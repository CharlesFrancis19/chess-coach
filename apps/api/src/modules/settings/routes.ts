import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";

import type { Database } from "../../db/client.js";
import { hasValidCsrfToken, isAllowedOrigin } from "../../http/csrf.js";
import { requireUser } from "../../http/require-auth.js";
import { getSettings, saveSettings } from "./repository.js";

export interface SettingsRoutesOptions {
  env: NodeJS.ProcessEnv;
  db?: Database;
}

const settingsSchema = z.object({
  provider: z.string().min(1).max(32),
  model: z.string().min(1).max(80),
  reasoning: z.enum(["low", "medium", "high"]),
});

export const settingsRoutes: FastifyPluginAsync<SettingsRoutesOptions> = async (app, options) => {
  const { db, env } = options;

  app.get("/api/settings", async (request, reply) => {
    if (!db) return reply.code(503).send({ error: "La base no está configurada" });
    const session = await requireUser(db, request, reply);
    if (!session) return reply;

    return reply.send({ settings: await getSettings(db, session.id) });
  });

  app.put(
    "/api/settings",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (request, reply) => {
      if (!db) return reply.code(503).send({ error: "La base no está configurada" });
      if (!isAllowedOrigin(request, env)) {
        return reply.code(403).send({ error: "Origen no permitido" });
      }
      if (!hasValidCsrfToken(request)) {
        return reply.code(403).send({ error: "Token CSRF inválido" });
      }

      const session = await requireUser(db, request, reply);
      if (!session) return reply;

      const parsed = settingsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Datos inválidos",
          issues: parsed.error.issues.map((issue) => issue.message),
        });
      }

      return reply.send({ settings: await saveSettings(db, session.id, parsed.data) });
    },
  );
};
