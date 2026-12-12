import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createDatabase, type DatabaseHandle } from "../src/db/client.js";
import type { GithubClient, GithubProfile } from "../src/modules/auth/github.js";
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

function cookies(jar: Record<string, string>): string {
  return Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

const profile: GithubProfile = {
  id: "123456",
  login: "ana",
  email: "ana@example.com",
};

const github: GithubClient = {
  async exchangeCode(code: string) {
    if (code !== "good-code") throw new Error("bad code");
    return "access-token";
  },
  async fetchProfile() {
    return profile;
  },
};

suite("github oauth", () => {
  const handle: DatabaseHandle = createDatabase(url ?? "");
  let app: FastifyInstance;

  const env = {
    NODE_ENV: "test",
    WEB_ORIGIN: ORIGIN,
    GITHUB_CLIENT_ID: "client-id",
    GITHUB_CLIENT_SECRET: "client-secret",
    GITHUB_CALLBACK_URL: "http://localhost:3001/api/auth/github/callback",
  };

  beforeAll(async () => {
    await migrate(handle.db, { migrationsFolder: "drizzle" });
    app = buildServer({ db: handle.db, env, github });
    await app.ready();
  });

  beforeEach(async () => {
    await handle.db.execute(sql`truncate table users cascade`);
  });

  afterAll(async () => {
    await app?.close();
    await handle.close();
  });

  async function startFlow() {
    const response = await app.inject({
      method: "GET",
      url: "/api/auth/github",
      headers: { origin: ORIGIN },
    });
    const state = jarFrom(response)["cc_oauth_state"] ?? "";
    return { response, state };
  }

  async function callback(state: string, code = "good-code") {
    return app.inject({
      method: "GET",
      url: `/api/auth/github/callback?code=${code}&state=${state}`,
      headers: { origin: ORIGIN, cookie: `cc_oauth_state=${state}` },
    });
  }

  it("expone GitHub en /api/config", async () => {
    const response = await app.inject({ method: "GET", url: "/api/config" });
    expect(response.json().auth.github).toBe(true);
  });

  it("redirige a GitHub con state y scope mínimo", async () => {
    const { response, state } = await startFlow();

    expect(response.statusCode).toBe(302);
    const location = new URL(response.headers.location ?? "");
    expect(location.origin).toBe("https://github.com");
    expect(location.pathname).toBe("/login/oauth/authorize");
    expect(location.searchParams.get("client_id")).toBe("client-id");
    expect(location.searchParams.get("scope")).toBe("user:email");
    expect(location.searchParams.get("state")).toBe(state);
    expect(state.length).toBeGreaterThan(20);
  });

  it("rechaza un state que no coincide", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/auth/github/callback?code=good-code&state=otro",
      headers: { origin: ORIGIN, cookie: "cc_oauth_state=esperado" },
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(`${ORIGIN}/login?error=state`);
  });

  it("crea la cuenta y la sesión en el callback", async () => {
    const { state } = await startFlow();
    const response = await callback(state);

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(`${ORIGIN}/`);

    const session = await app.inject({
      method: "GET",
      url: "/api/auth/session",
      headers: { cookie: cookies(jarFrom(response)) },
    });
    expect(session.json().user.email).toBe("ana@example.com");
  });

  it("reutiliza la cuenta en el segundo login", async () => {
    const first = await callback((await startFlow()).state);
    const firstId = (
      await app.inject({
        method: "GET",
        url: "/api/auth/session",
        headers: { cookie: cookies(jarFrom(first)) },
      })
    ).json().user.id as string;

    const second = await callback((await startFlow()).state);
    const secondId = (
      await app.inject({
        method: "GET",
        url: "/api/auth/session",
        headers: { cookie: cookies(jarFrom(second)) },
      })
    ).json().user.id as string;

    expect(secondId).toBe(firstId);
  });

  it("vincula GitHub a una cuenta existente por email", async () => {
    const registered = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { origin: ORIGIN },
      payload: { email: "ana@example.com", password: PASSWORD },
    });
    const userId = registered.json().user.id as string;

    const response = await callback((await startFlow()).state);
    const session = await app.inject({
      method: "GET",
      url: "/api/auth/session",
      headers: { cookie: cookies(jarFrom(response)) },
    });

    expect(session.json().user.id).toBe(userId);
  });

  it("redirige con error si GitHub falla", async () => {
    const response = await callback((await startFlow()).state, "bad-code");

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(`${ORIGIN}/login?error=github`);
  });
});

describe("github sin configurar", () => {
  it("devuelve 503", async () => {
    const app = buildServer({
      env: { NODE_ENV: "test", WEB_ORIGIN: ORIGIN },
    });
    await app.ready();

    const response = await app.inject({ method: "GET", url: "/api/auth/github" });
    expect(response.statusCode).toBe(503);

    const config = await app.inject({ method: "GET", url: "/api/config" });
    expect(config.json().auth.github).toBe(false);
    await app.close();
  });
});
