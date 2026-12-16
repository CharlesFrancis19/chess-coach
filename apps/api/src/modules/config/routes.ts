import { COACH_LIMITS, coachConfigSchema } from "@hearty22/chess-contracts";
import type { FastifyPluginAsync } from "fastify";

import type { AppConfig } from "../../config.js";
import { PROVIDERS, REASONING_LEVELS } from "../../providers/registry.js";

export interface ConfigRoutesOptions {
  config: AppConfig;
}

export const configRoutes: FastifyPluginAsync<ConfigRoutesOptions> = async (app, options) => {
  app.get("/api/config", async () =>
    coachConfigSchema.parse({
      mode: options.config.coach.mode,
      providers: PROVIDERS,
      reasoning: REASONING_LEVELS,
      auth: { github: options.config.github !== null },
      limits: {
        question: COACH_LIMITS.question,
        plies: COACH_LIMITS.plies,
        reportPlies: COACH_LIMITS.reportPlies,
      },
    }),
  );
};
