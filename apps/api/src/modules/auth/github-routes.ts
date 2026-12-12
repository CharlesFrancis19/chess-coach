import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";

import type { Database } from "../../db/client.js";
import { setCsrfCookie, setSessionCookie } from "../../http/cookies.js";
import { isAllowedOrigin, safeEqualStrings } from "../../http/csrf.js";
import { newToken } from "../../http/session.js";
import { createGithubClient, githubAuthorizeUrl, readGithubConfig } from "./github.js";
import type { GithubClient } from "./github.js";
import { loginWithGithub } from "./service.js";

export interface GithubRoutesOptions {
  env: NodeJS.ProcessEnv;
  db?: Database;
  github?: GithubClient;
}

const STATE_COOKIE = "cc_oauth_state";
const STATE_PATH = "/api/auth/github";

function webOrigin(env: NodeJS.ProcessEnv): string {
  const configured = env.WEB_ORIGIN?.split(",")[0]?.trim();
  return configured && configured.length > 0 ? configured : "http://localhost:5173";
}

function stateCookie(request: FastifyRequest) {
  return {
    path: STATE_PATH,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: request.protocol === "https",
  };
}

function fail(reply: FastifyReply, env: NodeJS.ProcessEnv, reason: string) {
  return reply.redirect(`${webOrigin(env)}/login?error=${reason}`, 302);
}

export const githubRoutes: FastifyPluginAsync<GithubRoutesOptions> = async (app, options) => {
  const { db, env } = options;
  const config = readGithubConfig(env);
  const client = options.github ?? (config ? createGithubClient(config) : null);

  app.get(
    "/api/auth/github",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      if (isAllowedOrigin(request, env) === false) {
        return reply.code(403).send({ error: "Origen no permitido" });
      }

      if (!config || !client) {
        return reply.code(503).send({ error: "GitHub OAuth no está configurado" });
      }

      const state = newToken();
      reply.setCookie(STATE_COOKIE, state, { ...stateCookie(request), maxAge: 600 });

      return reply.redirect(githubAuthorizeUrl(config, state), 302);
    },
  );

  app.get(
    "/api/auth/github/callback",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      if (!db) {
        return reply.code(503).send({ error: "La autenticación no está configurada" });
      }
      if (!client) {
        return reply.code(503).send({ error: "GitHub OAuth no está configurado" });
      }

      const query = request.query as { code?: string; state?: string };
      const cookieState = request.cookies[STATE_COOKIE];
      reply.clearCookie(STATE_COOKIE, stateCookie(request));

      if (
        !query.code ||
        !query.state ||
        !cookieState ||
        !safeEqualStrings(query.state, cookieState)
      ) {
        return fail(reply, env, "state");
      }

      try {
        const accessToken = await client.exchangeCode(query.code);
        const profile = await client.fetchProfile(accessToken);
        const result = await loginWithGithub(db, profile, request.headers["user-agent"]);

        setSessionCookie(request, reply, result.sessionToken);
        setCsrfCookie(request, reply, result.csrfToken);
        return reply.redirect(`${webOrigin(env)}/`, 302);
      } catch (cause) {
        request.log.error({ err: cause }, "github oauth failed");
        return fail(reply, env, "github");
      }
    },
  );
};
