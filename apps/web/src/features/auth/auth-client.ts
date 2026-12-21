import { apiFetch } from "../../shared/api";

export interface SessionUser {
  id: string;
  email: string;
  createdAt: string;
}

interface SessionResponse {
  user: SessionUser | null;
}

interface AuthConfig {
  auth?: { github?: boolean };
}

async function errorMessage(response: Response, fallback: string): Promise<string> {
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
    issues?: string[];
  } | null;
  return payload?.issues?.[0] ?? payload?.error ?? fallback;
}

export async function fetchSession(): Promise<SessionUser | null> {
  const response = await apiFetch("/api/auth/session");
  if (!response.ok) {
    return null;
  }
  const payload = (await response.json()) as SessionResponse;
  return payload.user;
}

export async function login(email: string, password: string): Promise<SessionUser> {
  const response = await apiFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    throw new Error(await errorMessage(response, "No se pudo iniciar sesión"));
  }

  const payload = (await response.json()) as SessionResponse;
  if (!payload.user) {
    throw new Error("No se pudo iniciar sesión");
  }
  return payload.user;
}

export async function register(email: string, password: string): Promise<SessionUser> {
  const response = await apiFetch("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    throw new Error(await errorMessage(response, "No se pudo crear la cuenta"));
  }

  const payload = (await response.json()) as SessionResponse;
  if (!payload.user) {
    throw new Error("No se pudo crear la cuenta");
  }
  return payload.user;
}

export async function logoutRequest(): Promise<void> {
  await apiFetch("/api/auth/logout", { method: "POST" });
}

export async function fetchGithubEnabled(): Promise<boolean> {
  try {
    const response = await apiFetch("/api/config");
    if (!response.ok) {
      return false;
    }
    const payload = (await response.json()) as AuthConfig;
    return payload.auth?.github === true;
  } catch {
    return false;
  }
}

export function startGithubLogin(): void {
  window.location.assign("/api/auth/github");
}
