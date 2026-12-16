import { timingSafeEqual } from "node:crypto";

import type { FastifyRequest } from "fastify";

import type { AppConfig } from "../config.js";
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
 * Con orígenes configurados, el header Origin debe pertenecer a la lista.
 * En producción, si no hay orígenes configurados, falla cerrado y rechaza
 * cualquier request con Origin de navegador. Las requests sin Origin (curl,
 * scripts) siguen protegidas por la cookie CSRF y SameSite.
 */
export function isAllowedOrigin(
  request: FastifyRequest,
  config: Pick<AppConfig, "webOrigins" | "isProduction">,
): boolean {
  const origin = request.headers.origin;

  if (config.webOrigins.length === 0) {
    return config.isProduction ? origin === undefined : true;
  }

  if (!origin) {
    return true;
  }

  return config.webOrigins.includes(origin);
}
