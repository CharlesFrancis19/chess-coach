import type { FastifyPluginAsync } from "fastify";

export interface HealthRoutesOptions {
  env: NodeJS.ProcessEnv;
}

export const healthRoutes: FastifyPluginAsync<HealthRoutesOptions> = async (app, options) => {
  app.get("/api/health", async () => ({
    status: "ok",
    service: "chess-coach-api",
    coach: {
      mode: options.env.COACH_API_KEY ? "env" : "byok",
    },
  }));
};
