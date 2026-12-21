import {
  authResponseSchema,
  coachConfigSchema,
  sessionResponseSchema,
  type PublicUser,
} from "@hearty22/chess-contracts";

import { apiFetch, expectOk, parseResponse } from "../../shared/api";

export type SessionUser = PublicUser;

export async function fetchSession(): Promise<SessionUser | null> {
  const response = await apiFetch("/api/auth/session");
  if (!response.ok) {
    return null;
  }
  const payload = await parseResponse(response, sessionResponseSchema, "No se pudo leer la sesión");
  return payload.user;
}

export async function login(email: string, password: string): Promise<SessionUser> {
  const response = await apiFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  const payload = await parseResponse(response, authResponseSchema, "No se pudo iniciar sesión");
  return payload.user;
}

export async function register(email: string, password: string): Promise<SessionUser> {
  const response = await apiFetch("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  const payload = await parseResponse(response, authResponseSchema, "No se pudo crear la cuenta");
  return payload.user;
}

export async function logoutRequest(): Promise<void> {
  const response = await apiFetch("/api/auth/logout", { method: "POST" });
  await expectOk(response, "No se pudo cerrar sesión");
}

export async function fetchGithubEnabled(): Promise<boolean> {
  try {
    const response = await apiFetch("/api/config");
    const payload = await parseResponse(response, coachConfigSchema, "No se pudo leer la config");
    return payload.auth.github;
  } catch {
    return false;
  }
}

export function startGithubLogin(): void {
  window.location.assign("/api/auth/github");
}
