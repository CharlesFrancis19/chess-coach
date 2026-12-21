import { timingSafeEqual } from "node:crypto";

import type { FastifyRequest } from "fastify";

import { CSRF_COOKIE } from "./cookies.js";

export function safeEqualStrings(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Defensa CSRF de doble cookie: el header debe coincidir con la cookie que
 * solo el JavaScript del origen propio puede leer.
 */
export function hasValidCsrfToken(request: FastifyRequest): boolean {
  const cookie = request.cookies[CSRF_COOKIE];
  const header = request.headers["x-csrf-token"];

  if (!cookie || typeof header !== "string" || header.length === 0) {
    return false;
  }

  return safeEqualStrings(cookie, header);
}

/**
 * Con `WEB_ORIGIN` definido, los métodos unsafe deben venir de un origen
 * permitido. Sin la variable (demo/self-host simple) no se restringe.
 */
export function isAllowedOrigin(request: FastifyRequest, env: NodeJS.ProcessEnv): boolean {
  const configured = env.WEB_ORIGIN?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (!configured || configured.length === 0) {
    return true;
  }

  const origin = request.headers.origin;
  if (!origin) {
    return true;
  }

  return configured.includes(origin);
}
