import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";

import type { AppConfig } from "../../config.js";
import type { Database } from "../../db/client.js";
import { setCsrfCookie, setSessionCookie } from "../../http/cookies.js";
import { safeEqualStrings } from "../../http/csrf.js";
import { HttpError } from "../../http/errors.js";
import { assertAllowedOrigin, requireDatabase } from "../../http/guards.js";
import { newToken } from "../../http/session.js";
import { createGithubClient, githubAuthorizeUrl, type GithubClient } from "./github.js";
import { loginWithGithub } from "./service.js";

export interface GithubRoutesOptions {
  config: AppConfig;
  db?: Database;
  github?: GithubClient;
}

const STATE_COOKIE = "cc_oauth_state";
const STATE_PATH = "/api/auth/github";

function webOrigin(config: AppConfig): string {
  return config.webOrigins[0] ?? "http://localhost:5173";
}

function stateCookie(request: FastifyRequest) {
  return {
    path: STATE_PATH,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: request.protocol === "https",
  };
}

function fail(reply: FastifyReply, config: AppConfig, reason: string) {
  return reply.redirect(`${webOrigin(config)}/login?error=${reason}`, 302);
}

export const githubRoutes: FastifyPluginAsync<GithubRoutesOptions> = async (app, options) => {
  const { config } = options;
  const githubConfig = config.github;
  const client = options.github ?? (githubConfig ? createGithubClient(githubConfig) : null);

  app.get(
    "/api/auth/github",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      assertAllowedOrigin(request, config);

      if (!githubConfig || !client) {
        throw new HttpError(503, "GitHub OAuth no está configurado");
      }

      const state = newToken();
      reply.setCookie(STATE_COOKIE, state, { ...stateCookie(request), maxAge: 600 });

      return reply.redirect(githubAuthorizeUrl(githubConfig, state), 302);
    },
  );

  app.get(
    "/api/auth/github/callback",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const db = requireDatabase(options.db, "La autenticación no está configurada");
      if (!client) {
        throw new HttpError(503, "GitHub OAuth no está configurado");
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
        return fail(reply, config, "state");
      }

      try {
        const accessToken = await client.exchangeCode(query.code);
        const profile = await client.fetchProfile(accessToken);
        const result = await loginWithGithub(db, profile, request.headers["user-agent"]);

        setSessionCookie(request, reply, result.sessionToken);
        setCsrfCookie(request, reply, result.csrfToken);
        return reply.redirect(`${webOrigin(config)}/`, 302);
      } catch (cause) {
        request.log.error({ err: cause }, "github oauth failed");
        return fail(reply, config, "github");
      }
    },
  );
};
