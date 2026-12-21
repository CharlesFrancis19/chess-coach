import { coachSettingsSchema, settingsResponseSchema } from "@hearty22/chess-contracts";
import type { FastifyPluginAsync } from "fastify";

import type { AppConfig } from "../../config.js";
import type { Database } from "../../db/client.js";
import { assertUnsafeRequestAllowed, requireDatabase } from "../../http/guards.js";
import { requireUser } from "../../http/require-auth.js";
import { parseInput } from "../../http/validation.js";
import { getSettings, saveSettings } from "./repository.js";

export interface SettingsRoutesOptions {
  config: AppConfig;
  db?: Database;
}

export const settingsRoutes: FastifyPluginAsync<SettingsRoutesOptions> = async (app, options) => {
  const { config } = options;

  app.get("/api/settings", async (request, reply) => {
    const db = requireDatabase(options.db);
    const session = await requireUser(db, request);
    return reply.send(
      settingsResponseSchema.parse({ settings: await getSettings(db, session.id) }),
    );
  });

  app.put(
    "/api/settings",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const db = requireDatabase(options.db);
      assertUnsafeRequestAllowed(request, config);
      const session = await requireUser(db, request);
      const settings = parseInput(coachSettingsSchema, request.body);
      const saved = await saveSettings(db, session.id, settings);
      return reply.send(settingsResponseSchema.parse({ settings: saved }));
    },
  );
};
