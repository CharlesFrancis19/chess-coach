import { describe, expect, it } from "vitest";

import { formatClock, formatEvalCp, formatEvaluation, formatResult } from "./format";

describe("formatClock", () => {
  it("muestra minutos y segundos", () => {
    expect(formatClock(300_000)).toBe("5:00");
    expect(formatClock(65_000)).toBe("1:05");
    expect(formatClock(3_600_000)).toBe("1:00:00");
  });

  it("muestra décimas bajo veinte segundos", () => {
    expect(formatClock(19_400)).toBe("19.4");
    expect(formatClock(500)).toBe("0.5");
    expect(formatClock(0)).toBe("0.0");
  });

  it("no muestra negativos", () => {
    expect(formatClock(-500)).toBe("0.0");
  });
});

describe("formatEvaluation", () => {
  it("muestra peones con signo", () => {
    expect(formatEvaluation(34, undefined)).toBe("+0.34");
    expect(formatEvaluation(-120, undefined)).toBe("-1.20");
    expect(formatEvaluation(0, undefined)).toBe("+0.00");
  });

  it("prioriza el mate", () => {
    expect(formatEvaluation(undefined, 3)).toBe("#3");
    expect(formatEvaluation(undefined, -2)).toBe("#-2");
  });

  it("devuelve guion sin datos", () => {
    expect(formatEvaluation(undefined, undefined)).toBe("—");
  });
});

describe("formatEvalCp", () => {
  it("detecta mates por el valor alto", () => {
    expect(formatEvalCp(10_000)).toBe("+M");
    expect(formatEvalCp(-10_000)).toBe("-M");
  });

  it("delega el resto a formatEvaluation", () => {
    expect(formatEvalCp(34)).toBe("+0.34");
    expect(formatEvalCp(undefined)).toBe("—");
  });
});

describe("formatResult", () => {
  it("traduce los resultados PGN", () => {
    expect(formatResult("1-0")).toBe("Ganaron blancas");
    expect(formatResult("0-1")).toBe("Ganaron negras");
    expect(formatResult("1/2-1/2")).toBe("Tablas");
    expect(formatResult("*")).toBe("En curso");
  });
});
