import { describe, expect, it } from "vitest";

import { clamp, round } from "../../src/shared/math.js";

describe("round", () => {
  it("redondea a un decimal por defecto", () => {
    expect(round(1.234)).toBe(1.2);
    expect(round(1.256)).toBe(1.3);
  });

  it("acepta otra cantidad de decimales", () => {
    expect(round(10, 0)).toBe(10);
    expect(round(1.23456, 3)).toBe(1.235);
  });
});

describe("clamp", () => {
  it("limita al rango cerrado", () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(50, 0, 10)).toBe(10);
  });
});
