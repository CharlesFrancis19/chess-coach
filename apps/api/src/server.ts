import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";

import { createAiGenerator, type CoachGenerator } from "./modules/coach/generate.js";
import { coachRoutes } from "./modules/coach/routes.js";
import { configRoutes } from "./modules/config/routes.js";
import { healthRoutes } from "./modules/health/routes.js";
import type { Database } from "./db/client.js";

export interface BuildServerOptions {
  generate?: CoachGenerator;
  env?: NodeJS.ProcessEnv;
  db?: Database;
}

function parseOrigins(env: NodeJS.ProcessEnv): string[] | true {
  const configured = env.WEB_ORIGIN?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return configured && configured.length > 0 ? configured : true;
}

export function buildServer(options: BuildServerOptions = {}): FastifyInstance {
  const env = options.env ?? process.env;
  const generate = options.generate ?? createAiGenerator();

  const app = Fastify({
    logger:
      env.NODE_ENV === "test"
        ? false
        : {
            redact: ['req.headers["x-coach-key"]', 'req.headers["authorization"]'],
          },
    bodyLimit: 512 * 1024,
  });

  void app.register(cors, {
    origin: parseOrigins(env),
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["content-type", "x-coach-key"],
  });

  void app.register(rateLimit, {
    max: 30,
    timeWindow: "1 minute",
  });

  void app.register(healthRoutes, { env, ...(options.db ? { db: options.db } : {}) });
  void app.register(configRoutes, { env });
  void app.register(coachRoutes, { env, generate });

  return app;
}
