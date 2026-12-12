import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createDatabase, type DatabaseHandle } from "../src/db/client.js";
import { buildServer } from "../src/server.js";

const url = process.env.DATABASE_URL;
const suite = url ? describe : describe.skip;

const ORIGIN = "http://localhost:5173";
const PASSWORD = "contraseña-larga-1";

function jarFrom(response: LightMyRequestResponse): Record<string, string> {
  const header = response.headers["set-cookie"];
  const list = Array.isArray(header) ? header : header ? [header] : [];
  const jar: Record<string, string> = {};

  for (const cookie of list) {
    const [pair] = cookie.split(";");
    if (!pair) continue;
    const index = pair.indexOf("=");
    jar[pair.slice(0, index)] = pair.slice(index + 1);
  }

  return jar;
}

function cookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

function setCookies(response: LightMyRequestResponse): string[] {
  const header = response.headers["set-cookie"];
  return Array.isArray(header) ? header : header ? [header] : [];
}

suite("auth", () => {
  const handle: DatabaseHandle = createDatabase(url ?? "");
  let app: FastifyInstance;

  beforeAll(async () => {
    await migrate(handle.db, { migrationsFolder: "drizzle" });
    app = buildServer({
      db: handle.db,
      env: { NODE_ENV: "test", WEB_ORIGIN: ORIGIN },
    });
    await app.ready();
  });

  beforeEach(async () => {
    await handle.db.execute(sql`truncate table users cascade`);
  });

  afterAll(async () => {
    await app?.close();
    await handle.close();
  });

  async function register(email = "ana@example.com", remoteAddress = "203.0.113.10") {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { origin: ORIGIN },
      payload: { email, password: PASSWORD },
      remoteAddress,
    });
    const jar = jarFrom(response);
    return { response, jar, cookie: cookieHeader(jar), csrf: jar["cc_csrf"] ?? "" };
  }

  it("registra, setea cookies y devuelve la sesión", async () => {
    const { response, jar, cookie, csrf } = await register();

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ user: { email: "ana@example.com" } });
    expect(jar["cc_session"]).toBeTruthy();
    expect(jar["cc_csrf"]).toBeTruthy();

    const cookies = setCookies(response);
    expect(cookies.find((value) => value.startsWith("cc_session="))).toContain("HttpOnly");
    expect(cookies.find((value) => value.startsWith("cc_session="))).toContain("SameSite=Lax");
    expect(cookies.find((value) => value.startsWith("cc_csrf="))).not.toContain("HttpOnly");

    const session = await app.inject({
      method: "GET",
      url: "/api/auth/session",
      headers: { cookie },
      remoteAddress: "203.0.113.10",
    });

    expect(session.statusCode).toBe(200);
    expect(session.json()).toMatchObject({
      user: { email: "ana@example.com" },
      csrfToken: csrf,
    });
  });

  it("normaliza el email y rechaza duplicados", async () => {
    const first = await register("  Ana@Example.COM ");
    expect(first.response.statusCode).toBe(201);
    expect(first.response.json().user.email).toBe("ana@example.com");

    const duplicate = await register("ana@example.com", "203.0.113.11");
    expect(duplicate.response.statusCode).toBe(409);
  });

  it("rechaza contraseñas cortas", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { origin: ORIGIN },
      payload: { email: "corta@example.com", password: "corta" },
      remoteAddress: "203.0.113.12",
    });

    expect(response.statusCode).toBe(400);
  });

  it("login correcto e incorrecto", async () => {
    await register("login@example.com");

    const wrong = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: ORIGIN },
      payload: { email: "login@example.com", password: "no-es-la-clave" },
      remoteAddress: "203.0.113.13",
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json().error).toBe("Email o contraseña incorrectos");

    const right = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: ORIGIN },
      payload: { email: "login@example.com", password: PASSWORD },
      remoteAddress: "203.0.113.13",
    });
    expect(right.statusCode).toBe(200);
    expect(jarFrom(right)["cc_session"]).toBeTruthy();
  });

  it("bloquea la cuenta tras cinco fallos", async () => {
    await register("lock@example.com");

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        headers: { origin: ORIGIN },
        payload: { email: "lock@example.com", password: "incorrecta-123" },
        remoteAddress: "203.0.113.14",
      });
      expect(response.statusCode).toBe(401);
    }

    const blocked = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: ORIGIN },
      payload: { email: "lock@example.com", password: PASSWORD },
      remoteAddress: "203.0.113.14",
    });
    expect(blocked.statusCode).toBe(401);
  });

  it("devuelve 429 al superar el límite de intentos", async () => {
    const limited = buildServer({
      db: handle.db,
      env: { NODE_ENV: "test", WEB_ORIGIN: ORIGIN },
      rateLimit: true,
    });
    await limited.ready();

    try {
      let last = 0;
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const response = await limited.inject({
          method: "POST",
          url: "/api/auth/register",
          headers: { origin: ORIGIN },
          payload: { email: `limit${attempt}@example.com`, password: PASSWORD },
        });
        last = response.statusCode;
      }

      expect(last).toBe(429);
    } finally {
      await limited.close();
    }
  });

  it("logout exige CSRF y revoca la sesión", async () => {
    const { cookie, csrf } = await register("logout@example.com");

    const withoutCsrf = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie, origin: ORIGIN },
      remoteAddress: "203.0.113.16",
    });
    expect(withoutCsrf.statusCode).toBe(403);

    const logout = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie, origin: ORIGIN, "x-csrf-token": csrf },
      remoteAddress: "203.0.113.16",
    });
    expect(logout.statusCode).toBe(204);

    const session = await app.inject({
      method: "GET",
      url: "/api/auth/session",
      headers: { cookie },
      remoteAddress: "203.0.113.16",
    });
    expect(session.json().user).toBeNull();
  });

  it("cambia la contraseña y revoca las otras sesiones", async () => {
    const deviceA = await register("change@example.com", "203.0.113.17");
    const deviceB = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { origin: ORIGIN },
      payload: { email: "change@example.com", password: PASSWORD },
      remoteAddress: "203.0.113.18",
    });

    const wrong = await app.inject({
      method: "POST",
      url: "/api/auth/password",
      headers: {
        cookie: deviceA.cookie,
        origin: ORIGIN,
        "x-csrf-token": deviceA.csrf,
      },
      payload: { currentPassword: "no-es-la-clave", newPassword: "nueva-clave-123" },
      remoteAddress: "203.0.113.17",
    });
    expect(wrong.statusCode).toBe(400);

    const changed = await app.inject({
      method: "POST",
      url: "/api/auth/password",
      headers: {
        cookie: deviceA.cookie,
        origin: ORIGIN,
        "x-csrf-token": deviceA.csrf,
      },
      payload: { currentPassword: PASSWORD, newPassword: "nueva-clave-123" },
      remoteAddress: "203.0.113.17",
    });
    expect(changed.statusCode).toBe(200);

    const sessionB = await app.inject({
      method: "GET",
      url: "/api/auth/session",
      headers: { cookie: cookieHeader(jarFrom(deviceB)) },
      remoteAddress: "203.0.113.18",
    });
    expect(sessionB.json().user).toBeNull();

    const sessionA = await app.inject({
      method: "GET",
      url: "/api/auth/session",
      headers: { cookie: deviceA.cookie },
      remoteAddress: "203.0.113.17",
    });
    expect(sessionA.json().user).not.toBeNull();
  });

  it("rechaza orígenes no permitidos", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { origin: "https://evil.example" },
      payload: { email: "evil@example.com", password: PASSWORD },
      remoteAddress: "203.0.113.19",
    });

    expect(response.statusCode).toBe(403);
  });
});
