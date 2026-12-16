import type { FastifyRequest } from "fastify";

import type { AppConfig } from "../config.js";
import type { Database } from "../db/client.js";
import { hasValidCsrfToken, isAllowedOrigin } from "./csrf.js";
import { HttpError } from "./errors.js";

export function requireDatabase(
  db: Database | undefined,
  message = "La base no está configurada",
): Database {
  if (!db) {
    throw new HttpError(503, message);
  }
  return db;
}

export function assertAllowedOrigin(
  request: FastifyRequest,
  config: Pick<AppConfig, "webOrigins" | "isProduction">,
): void {
  if (!isAllowedOrigin(request, config)) {
    throw new HttpError(403, "Origen no permitido");
  }
}

export function assertValidCsrf(request: FastifyRequest): void {
  if (!hasValidCsrfToken(request)) {
    throw new HttpError(403, "Token CSRF inválido");
  }
}

/** Origen permitido + token CSRF para métodos unsafe con sesión. */
export function assertUnsafeRequestAllowed(
  request: FastifyRequest,
  config: Pick<AppConfig, "webOrigins" | "isProduction">,
): void {
  assertAllowedOrigin(request, config);
  assertValidCsrf(request);
}
