export const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

export function readCookie(name: string): string | null {
  const prefix = `${name}=`;
  for (const part of document.cookie.split("; ")) {
    if (part.startsWith(prefix)) {
      return decodeURIComponent(part.slice(prefix.length));
    }
  }
  return null;
}

/**
 * Fetch contra la API con cookies de sesión y CSRF automático en métodos
 * unsafe. En desarrollo y producción el navegador pega a `/api` del mismo
 * origen; Vite y nginx/Vercel hacen de proxy.
 */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const method = (init.method ?? "GET").toUpperCase();

  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const token = readCookie("cc_csrf");
    if (token) {
      headers.set("x-csrf-token", token);
    }
  }

  return fetch(apiUrl(path), {
    credentials: "include",
    ...init,
    headers,
  });
}
