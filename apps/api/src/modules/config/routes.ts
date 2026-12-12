import type { FastifyPluginAsync } from "fastify";

import { PROVIDERS, REASONING_LEVELS } from "../../providers/registry.js";

export interface ConfigRoutesOptions {
  env: NodeJS.ProcessEnv;
}

export const configRoutes: FastifyPluginAsync<ConfigRoutesOptions> = async (app, options) => {
  app.get("/api/config", async () => ({
    mode: options.env.COACH_API_KEY ? "env" : "byok",
    providers: PROVIDERS,
    reasoning: REASONING_LEVELS,
    auth: {
      github: Boolean(
        options.env.GITHUB_CLIENT_ID &&
        options.env.GITHUB_CLIENT_SECRET &&
        options.env.GITHUB_CALLBACK_URL,
      ),
    },
    limits: {
      question: 500,
      plies: 5,
      reportPlies: 200,
    },
  }));
};
