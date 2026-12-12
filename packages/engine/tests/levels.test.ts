import { describe, expect, it } from "vitest";

import { EngineError } from "../src/errors.js";
import { DEFAULT_LEVEL_ID, ENGINE_LEVELS, getLevel, movetimeFor } from "../src/levels.js";

describe("ENGINE_LEVELS", () => {
  it("define cuatro niveles con skill válido", () => {
    expect(ENGINE_LEVELS).toHaveLength(4);
    for (const level of ENGINE_LEVELS) {
      expect(level.skill).toBeGreaterThanOrEqual(0);
      expect(level.skill).toBeLessThanOrEqual(20);
      expect(level.movetimeMs).toBeGreaterThan(0);
      expect(level.label.length).toBeGreaterThan(0);
    }
  });

  it("ordena los niveles de menor a mayor fuerza", () => {
    for (let index = 1; index < ENGINE_LEVELS.length; index += 1) {
      expect(ENGINE_LEVELS[index]!.skill).toBeGreaterThan(ENGINE_LEVELS[index - 1]!.skill);
    }
  });

  it("tiene un nivel por defecto existente", () => {
    expect(ENGINE_LEVELS.some((level) => level.id === DEFAULT_LEVEL_ID)).toBe(true);
  });
});

describe("getLevel", () => {
  it("devuelve el nivel pedido", () => {
    expect(getLevel("club").label).toBe("Club");
  });

  it("falla con un nivel desconocido", () => {
    expect.assertions(2);
    try {
      getLevel("imposible");
    } catch (error) {
      expect(error).toBeInstanceOf(EngineError);
      expect(error).toMatchObject({ code: "UNKNOWN_LEVEL" });
    }
  });
});

describe("movetimeFor", () => {
  const level = getLevel("club");

  it("usa el tiempo del nivel si hay reloj de sobra", () => {
    expect(movetimeFor(level, 60_000)).toBe(level.movetimeMs);
  });

  it("recorta al tiempo restante dejando margen", () => {
    expect(movetimeFor(level, 400)).toBe(390);
  });

  it("nunca baja del mínimo ni devuelve negativos", () => {
    expect(movetimeFor(level, 5)).toBe(10);
    expect(movetimeFor(level, 0)).toBe(10);
    expect(movetimeFor(level, -100)).toBe(10);
  });
});
