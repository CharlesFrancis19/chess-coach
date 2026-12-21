import { describe, expect, it } from "vitest";

import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("trata variables vacías como ausentes y aplica defaults", () => {
    const config = loadConfig({
      DATABASE_URL: "",
      COACH_API_KEY: "",
      COACH_MODEL: "",
      PORT: "",
    });

    expect(config.nodeEnv).toBe("development");
    expect(config.isProduction).toBe(false);
    expect(config.port).toBeUndefined();
    expect(config.databaseUrl).toBeUndefined();
    expect(config.webOrigins).toEqual([]);
    expect(config.trustProxy).toBe(false);
    expect(config.coach).toEqual({
      mode: "byok",
      provider: "deepseek",
      model: undefined,
      reasoning: "medium",
      apiKey: undefined,
    });
    expect(config.github).toBeNull();
  });

  it("acepta valores válidos y deduce los modos", () => {
    const config = loadConfig({
      NODE_ENV: "production",
      PORT: "4000",
      DATABASE_URL: "postgres://localhost/db",
      WEB_ORIGIN: "https://app.example, https://www.example/ ",
      COACH_API_KEY: "secret-key",
      COACH_PROVIDER: "openai",
      COACH_MODEL: "gpt-5.1",
      COACH_REASONING: "high",
      GITHUB_CLIENT_ID: "id",
      GITHUB_CLIENT_SECRET: "secret",
      GITHUB_CALLBACK_URL: "https://app.example/api/auth/github/callback",
    });

    expect(config).toMatchObject({
      nodeEnv: "production",
      isProduction: true,
      port: 4000,
      databaseUrl: "postgres://localhost/db",
      webOrigins: ["https://app.example", "https://www.example/"],
      trustProxy: true,
      coach: {
        mode: "env",
        provider: "openai",
        model: "gpt-5.1",
        reasoning: "high",
        apiKey: "secret-key",
      },
      github: {
        clientId: "id",
        clientSecret: "secret",
        callbackUrl: "https://app.example/api/auth/github/callback",
      },
    });
  });

  it("rechaza un proveedor desconocido", () => {
    expect(() => loadConfig({ COACH_PROVIDER: "mistral" })).toThrow();
  });

  it("exige WEB_ORIGIN en producción", () => {
    expect(() => loadConfig({ NODE_ENV: "production" })).toThrow(/WEB_ORIGIN/);
  });

  it("exige las tres variables de GitHub juntas", () => {
    expect(() => loadConfig({ GITHUB_CLIENT_ID: "id" })).toThrow(/GITHUB/);
  });

  it("acepta TRUST_PROXY explícito", () => {
    expect(
      loadConfig({ NODE_ENV: "production", WEB_ORIGIN: "https://a", TRUST_PROXY: "10.0.0.0/8" })
        .trustProxy,
    ).toBe("10.0.0.0/8");
    expect(
      loadConfig({ NODE_ENV: "production", WEB_ORIGIN: "https://a", TRUST_PROXY: "false" })
        .trustProxy,
    ).toBe(false);
    expect(loadConfig({ TRUST_PROXY: "true" }).trustProxy).toBe(true);
    expect(() => loadConfig({ TRUST_PROXY: "nope!" })).toThrow();
  });
});
