import { changePasswordSchema, credentialsSchema } from "@hearty22/chess-contracts";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";

import type { AppConfig } from "../../config.js";
import type { Database } from "../../db/client.js";
import {
  clearAuthCookies,
  CSRF_COOKIE,
  setCsrfCookie,
  setSessionCookie,
} from "../../http/cookies.js";
import { HttpError } from "../../http/errors.js";
import { assertAllowedOrigin, assertValidCsrf, requireDatabase } from "../../http/guards.js";
import { requireUser } from "../../http/require-auth.js";
import { loadSessionFromRequest } from "../../http/session.js";
import { parseInput } from "../../http/validation.js";
import { changePassword, login, register, revokeAllSessions, revokeSession } from "./service.js";

export interface AuthRoutesOptions {
  config: AppConfig;
  db?: Database;
}

function userAgent(request: FastifyRequest): string | undefined {
  const value = request.headers["user-agent"];
  return typeof value === "string" ? value : undefined;
}

export const authRoutes: FastifyPluginAsync<AuthRoutesOptions> = async (app, options) => {
  const { config } = options;
  const authUnavailable = "La autenticación no está configurada";

  app.post(
    "/api/auth/register",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const db = requireDatabase(options.db, authUnavailable);
      assertAllowedOrigin(request, config);
      const input = parseInput(credentialsSchema, request.body);

      const result = await register(db, input, userAgent(request));
      if (!result.ok) {
        throw new HttpError(409, "No se pudo crear la cuenta. Si ya tenés una, iniciá sesión.");
      }

      setSessionCookie(request, reply, result.sessionToken);
      setCsrfCookie(request, reply, result.csrfToken);
      return reply.code(201).send({ user: result.user });
    },
  );

  app.post(
    "/api/auth/login",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const db = requireDatabase(options.db, authUnavailable);
      assertAllowedOrigin(request, config);
      const input = parseInput(credentialsSchema, request.body);

      const result = await login(db, input, userAgent(request));
      if (!result.ok) {
        throw new HttpError(401, "Email o contraseña incorrectos");
      }

      setSessionCookie(request, reply, result.sessionToken);
      setCsrfCookie(request, reply, result.csrfToken);
      return reply.send({ user: result.user });
    },
  );

  app.get(
    "/api/auth/session",
    { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const db = requireDatabase(options.db, authUnavailable);
      const session = await loadSessionFromRequest(db, request);
      if (!session) {
        return reply.send({ user: null });
      }

      return reply.send({
        user: {
          id: session.id,
          email: session.email,
          createdAt: session.createdAt.toISOString(),
        },
        csrfToken: request.cookies[CSRF_COOKIE] ?? null,
      });
    },
  );

  app.post(
    "/api/auth/logout",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (request, reply) => {
      assertAllowedOrigin(request, config);
      assertValidCsrf(request);

      if (options.db) {
        const session = await loadSessionFromRequest(options.db, request);
        if (session) {
          await revokeSession(options.db, session.sessionId);
        }
      }

      clearAuthCookies(request, reply);
      return reply.code(204).send();
    },
  );

  app.post(
    "/api/auth/logout-all",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const db = requireDatabase(options.db, authUnavailable);
      assertAllowedOrigin(request, config);
      assertValidCsrf(request);

      const session = await loadSessionFromRequest(db, request);
      if (!session) {
        throw new HttpError(401, "Sesión inválida");
      }

      await revokeAllSessions(db, session.id);
      clearAuthCookies(request, reply);
      return reply.code(204).send();
    },
  );

  app.post(
    "/api/auth/password",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const db = requireDatabase(options.db, authUnavailable);
      assertAllowedOrigin(request, config);
      assertValidCsrf(request);
      const session = await requireUser(db, request);
      const input = parseInput(changePasswordSchema, request.body);

      const result = await changePassword(db, {
        userId: session.id,
        sessionId: session.sessionId,
        ...input,
      });

      if (!result.ok) {
        throw new HttpError(400, "La contraseña actual no es correcta");
      }

      return reply.send({ ok: true });
    },
  );
};
