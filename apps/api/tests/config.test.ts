import { describe, expect, it } from "vitest";

import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("trata variables vacías como ausentes", () => {
    const config = loadConfig({
      DATABASE_URL: "",
      COACH_API_KEY: "",
      COACH_MODEL: "",
      PORT: "",
    });

    expect(config).toEqual({ PORT: undefined });
  });

  it("acepta valores válidos", () => {
    const config = loadConfig({
      PORT: "4000",
      DATABASE_URL: "postgres://localhost/db",
      COACH_PROVIDER: "openai",
      COACH_MODEL: "gpt-5.1",
      COACH_REASONING: "high",
    });

    expect(config.PORT).toBe(4000);
    expect(config.COACH_PROVIDER).toBe("openai");
    expect(config.COACH_REASONING).toBe("high");
  });

  it("rechaza un proveedor desconocido", () => {
    expect(() => loadConfig({ COACH_PROVIDER: "mistral" })).toThrow();
  });
});
