import { describe, expect, it } from "vitest";

import {
  MATE_CP,
  mateToCp,
  rawCp,
  toWhiteCp,
  whiteWinPercent,
  winPercentFor,
} from "../../src/evaluation/normalize.js";

describe("mateToCp", () => {
  it("da magnitudes mayores a los mates más cercanos", () => {
    expect(mateToCp(1)).toBeGreaterThan(mateToCp(3));
    expect(mateToCp(1)).toBeGreaterThan(0);
    expect(mateToCp(1)).toBeLessThan(MATE_CP);
  });

  it("es simétrico para quien recibe el mate", () => {
    expect(mateToCp(-1)).toBe(-mateToCp(1));
    expect(mateToCp(-5)).toBe(-mateToCp(5));
  });

  it("acota la distancia para no salir del rango", () => {
    expect(mateToCp(500)).toBe(mateToCp(100));
    expect(mateToCp(500)).toBeGreaterThan(0);
  });
});

describe("rawCp", () => {
  it("usa cp cuando no hay mate", () => {
    expect(rawCp({ cp: 42 })).toBe(42);
  });

  it("prioriza el mate sobre cp", () => {
    expect(rawCp({ cp: 0, mate: 2 })).toBe(mateToCp(2));
  });
});

describe("toWhiteCp", () => {
  it("deja igual la evaluación si mueven blancas", () => {
    expect(toWhiteCp({ cp: 80 }, "white")).toBe(80);
  });

  it("invierte la evaluación si mueven negras", () => {
    expect(toWhiteCp({ cp: 80 }, "black")).toBe(-80);
    expect(toWhiteCp({ cp: -80 }, "black")).toBe(80);
  });
});

describe("whiteWinPercent", () => {
  it("está en 50 con evaluación igualada", () => {
    expect(whiteWinPercent(0)).toBeCloseTo(50, 5);
  });

  it("se mantiene entre 0 y 100", () => {
    for (const cp of [-20000, -1000, -100, 0, 100, 1000, 20000]) {
      const value = whiteWinPercent(cp);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }
  });

  it("es simétrica entre colores", () => {
    for (const cp of [50, 200, 900]) {
      expect(whiteWinPercent(cp) + whiteWinPercent(-cp)).toBeCloseTo(100, 5);
      expect(winPercentFor(cp, "white")).toBeCloseTo(whiteWinPercent(cp), 5);
      expect(winPercentFor(cp, "black")).toBeCloseTo(whiteWinPercent(-cp), 5);
    }
  });

  it("crece con la ventaja de blancas", () => {
    expect(whiteWinPercent(300)).toBeGreaterThan(whiteWinPercent(100));
    expect(whiteWinPercent(100)).toBeGreaterThan(whiteWinPercent(0));
  });
});
