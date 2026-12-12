import type { FastifyReply, FastifyRequest } from "fastify";

export const SESSION_COOKIE = "cc_session";
export const CSRF_COOKIE = "cc_csrf";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * `secure: "auto"` marca la cookie como Secure solo si la request llegó por
 * HTTPS. Permite probar Docker en http://localhost y producción en HTTPS.
 */
function baseOptions(request: FastifyRequest) {
  return {
    path: "/",
    sameSite: "lax" as const,
    secure: request.protocol === "https",
  };
}

export function setSessionCookie(
  request: FastifyRequest,
  reply: FastifyReply,
  token: string,
): void {
  reply.setCookie(SESSION_COOKIE, token, {
    ...baseOptions(request),
    httpOnly: true,
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function setCsrfCookie(request: FastifyRequest, reply: FastifyReply, token: string): void {
  reply.setCookie(CSRF_COOKIE, token, {
    ...baseOptions(request),
    httpOnly: false,
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export function clearAuthCookies(request: FastifyRequest, reply: FastifyReply): void {
  reply.clearCookie(SESSION_COOKIE, baseOptions(request));
  reply.clearCookie(CSRF_COOKIE, baseOptions(request));
}
