import { describe, expect, it } from "vitest";

import { accuracyFromWinLoss, round, winLoss } from "../src/accuracy.js";

describe("accuracyFromWinLoss", () => {
  it("da 100 sin pérdida", () => {
    expect(accuracyFromWinLoss(0)).toBe(100);
    expect(accuracyFromWinLoss(-1)).toBe(100);
  });

  it("baja a medida que crece la pérdida", () => {
    expect(accuracyFromWinLoss(5)).toBeGreaterThan(accuracyFromWinLoss(15));
    expect(accuracyFromWinLoss(15)).toBeGreaterThan(accuracyFromWinLoss(40));
  });

  it("se mantiene en el rango 0..100", () => {
    for (const loss of [0, 1, 10, 25, 50, 80, 100, 500, 10000]) {
      const value = accuracyFromWinLoss(loss);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }
  });

  it("tolera valores no finitos", () => {
    expect(accuracyFromWinLoss(Number.NaN)).toBe(100);
    expect(accuracyFromWinLoss(Number.POSITIVE_INFINITY)).toBe(100);
  });
});

describe("winLoss", () => {
  it("es 0 cuando la jugada no cambia la probabilidad", () => {
    expect(winLoss({ evalBeforeCpWhite: 100, evalAfterCpWhite: 100, mover: "white" })).toBe(0);
  });

  it("mide la caída del que movió", () => {
    const loss = winLoss({ evalBeforeCpWhite: 300, evalAfterCpWhite: -100, mover: "white" });
    expect(loss).toBeGreaterThan(20);
  });

  it("nunca es negativa", () => {
    expect(winLoss({ evalBeforeCpWhite: 0, evalAfterCpWhite: 900, mover: "white" })).toBe(0);
  });

  it("es equivalente para negras con signo invertido", () => {
    const white = winLoss({ evalBeforeCpWhite: 300, evalAfterCpWhite: -100, mover: "white" });
    const black = winLoss({ evalBeforeCpWhite: -300, evalAfterCpWhite: 100, mover: "black" });
    expect(black).toBeCloseTo(white, 5);
  });
});

describe("round", () => {
  it("redondea a un decimal por defecto", () => {
    expect(round(1.234)).toBe(1.2);
    expect(round(1.256)).toBe(1.3);
    expect(round(10, 0)).toBe(10);
  });
});
