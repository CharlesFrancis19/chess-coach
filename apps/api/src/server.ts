import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";

import type { Database } from "./db/client.js";
import { githubRoutes } from "./modules/auth/github-routes.js";
import type { GithubClient } from "./modules/auth/github.js";
import { authRoutes } from "./modules/auth/routes.js";
import { createAiGenerator, type CoachGenerator } from "./modules/coach/generate.js";
import { coachRoutes } from "./modules/coach/routes.js";
import { configRoutes } from "./modules/config/routes.js";
import { gamesRoutes } from "./modules/games/routes.js";
import { healthRoutes } from "./modules/health/routes.js";
import { settingsRoutes } from "./modules/settings/routes.js";

export interface BuildServerOptions {
  generate?: CoachGenerator;
  env?: NodeJS.ProcessEnv;
  db?: Database;
  github?: GithubClient;
  /** Por defecto se desactiva en tests para no compartir el contador entre casos. */
  rateLimit?: boolean;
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
            redact: [
              'req.headers["x-coach-key"]',
              'req.headers["authorization"]',
              'req.headers["cookie"]',
              'req.headers["x-csrf-token"]',
            ],
          },
    bodyLimit: 512 * 1024,
    trustProxy: true,
  });

  void app.register(cookie);

  void app.register(cors, {
    origin: parseOrigins(env),
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["content-type", "x-coach-key", "x-csrf-token"],
  });

  const rateLimitEnabled = options.rateLimit ?? env.NODE_ENV !== "test";
  if (rateLimitEnabled) {
    void app.register(rateLimit, {
      max: 30,
      timeWindow: "1 minute",
    });
  }

  void app.register(healthRoutes, { env, ...(options.db ? { db: options.db } : {}) });
  void app.register(configRoutes, { env });
  void app.register(settingsRoutes, { env, ...(options.db ? { db: options.db } : {}) });
  void app.register(gamesRoutes, { env, ...(options.db ? { db: options.db } : {}) });
  void app.register(coachRoutes, { env, generate });
  void app.register(authRoutes, { env, ...(options.db ? { db: options.db } : {}) });
  void app.register(githubRoutes, {
    env,
    ...(options.db ? { db: options.db } : {}),
    ...(options.github ? { github: options.github } : {}),
  });

  return app;
}
