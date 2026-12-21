import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";

import type { Database } from "../../db/client.js";
import {
  clearAuthCookies,
  CSRF_COOKIE,
  setCsrfCookie,
  setSessionCookie,
} from "../../http/cookies.js";
import { hasValidCsrfToken, isAllowedOrigin } from "../../http/csrf.js";
import { loadSessionFromRequest } from "../../http/session.js";
import { changePasswordSchema, credentialsSchema } from "./schemas.js";
import { changePassword, login, register, revokeAllSessions, revokeSession } from "./service.js";

export interface AuthRoutesOptions {
  env: NodeJS.ProcessEnv;
  db?: Database;
}

function unavailable(reply: FastifyReply) {
  return reply.code(503).send({ error: "La autenticación no está configurada" });
}

function userAgent(request: FastifyRequest): string | undefined {
  const value = request.headers["user-agent"];
  return typeof value === "string" ? value : undefined;
}

function rejectOrigin(request: FastifyRequest, reply: FastifyReply, env: NodeJS.ProcessEnv) {
  if (isAllowedOrigin(request, env)) {
    return false;
  }
  void reply.code(403).send({ error: "Origen no permitido" });
  return true;
}

function rejectCsrf(request: FastifyRequest, reply: FastifyReply) {
  if (hasValidCsrfToken(request)) {
    return false;
  }
  void reply.code(403).send({ error: "Token CSRF inválido" });
  return true;
}

function applyCookies(
  request: FastifyRequest,
  reply: FastifyReply,
  sessionToken: string,
  csrfToken: string,
): void {
  setSessionCookie(request, reply, sessionToken);
  setCsrfCookie(request, reply, csrfToken);
}

export const authRoutes: FastifyPluginAsync<AuthRoutesOptions> = async (app, options) => {
  const { db, env } = options;

  app.post(
    "/api/auth/register",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      if (!db) return unavailable(reply);
      if (rejectOrigin(request, reply, env)) return reply;

      const parsed = credentialsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Datos inválidos",
          issues: parsed.error.issues.map((issue) => issue.message),
        });
      }

      const result = await register(db, parsed.data, userAgent(request));
      if (!result.ok) {
        return reply.code(409).send({
          error: "No se pudo crear la cuenta. Si ya tenés una, iniciá sesión.",
        });
      }

      applyCookies(request, reply, result.sessionToken, result.csrfToken);
      return reply.code(201).send({ user: result.user });
    },
  );

  app.post(
    "/api/auth/login",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      if (!db) return unavailable(reply);
      if (rejectOrigin(request, reply, env)) return reply;

      const parsed = credentialsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Datos inválidos",
          issues: parsed.error.issues.map((issue) => issue.message),
        });
      }

      const result = await login(db, parsed.data, userAgent(request));
      if (!result.ok) {
        return reply.code(401).send({ error: "Email o contraseña incorrectos" });
      }

      applyCookies(request, reply, result.sessionToken, result.csrfToken);
      return reply.send({ user: result.user });
    },
  );

  app.get(
    "/api/auth/session",
    { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (request, reply) => {
      if (!db) return unavailable(reply);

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
      if (rejectOrigin(request, reply, env)) return reply;
      if (rejectCsrf(request, reply)) return reply;

      if (db) {
        const session = await loadSessionFromRequest(db, request);
        if (session) {
          await revokeSession(db, session.sessionId);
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
      if (!db) return unavailable(reply);
      if (rejectOrigin(request, reply, env)) return reply;
      if (rejectCsrf(request, reply)) return reply;

      const session = await loadSessionFromRequest(db, request);
      if (!session) {
        return reply.code(401).send({ error: "Sesión inválida" });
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
      if (!db) return unavailable(reply);
      if (rejectOrigin(request, reply, env)) return reply;
      if (rejectCsrf(request, reply)) return reply;

      const session = await loadSessionFromRequest(db, request);
      if (!session) {
        return reply.code(401).send({ error: "Sesión inválida" });
      }

      const parsed = changePasswordSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Datos inválidos",
          issues: parsed.error.issues.map((issue) => issue.message),
        });
      }

      const result = await changePassword(db, {
        userId: session.id,
        sessionId: session.sessionId,
        ...parsed.data,
      });

      if (!result.ok) {
        return reply.code(400).send({ error: "La contraseña actual no es correcta" });
      }

      return reply.send({ ok: true });
    },
  );
};
