import { describe, expect, it } from "vitest";

import { buildCoachPrompt } from "../../src/coach/prompt.js";
import { sampleReport } from "../support/fixtures.js";

describe("buildCoachPrompt", () => {
  it("devuelve un system con el esquema y un user parseable", () => {
    const prompt = buildCoachPrompt({ report: sampleReport(), plies: [1, 2] });

    expect(prompt.system).toContain('"claims"');
    expect(prompt.system).toContain("allowedPlies");
    expect(() => JSON.parse(prompt.user)).not.toThrow();
  });

  it("no filtra el PGN ni jugadas fuera de la evidencia", () => {
    const prompt = buildCoachPrompt({ report: sampleReport(), plies: [1] });
    const user = JSON.parse(prompt.user) as { allowedPlies: number[] };

    expect(user.allowedPlies).toEqual([1]);
    expect(prompt.user).not.toContain("1. e4");
    expect(prompt.user).not.toContain("Event");
  });

  it("cambia el idioma del system", () => {
    const es = buildCoachPrompt({ report: sampleReport(), plies: [1], language: "es" });
    const en = buildCoachPrompt({ report: sampleReport(), plies: [1], language: "en" });

    expect(es.system).toContain("coach de ajedrez");
    expect(en.system).toContain("chess coach");
    expect(es.evidence.language).toBe("es");
    expect(en.evidence.language).toBe("en");
  });
});
