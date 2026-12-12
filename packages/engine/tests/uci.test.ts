import { describe, expect, it } from "vitest";

import { parseBestMove, parseInfo } from "../src/uci.js";

describe("parseInfo", () => {
  it("parsea una línea completa con cp, nodos y pv", () => {
    const update = parseInfo(
      "info depth 18 seldepth 24 multipv 1 score cp 34 nodes 123456 nps 500000 time 250 pv e2e4 e7e5 g1f3",
    );

    expect(update).toMatchObject({
      depth: 18,
      seldepth: 24,
      multipv: 1,
      cp: 34,
      nodes: 123456,
      nps: 500000,
      timeMs: 250,
      pvUci: ["e2e4", "e7e5", "g1f3"],
    });
  });

  it("parsea mate", () => {
    const update = parseInfo("info depth 12 score mate -3 pv h7h8q");

    expect(update).toMatchObject({ depth: 12, mate: -3, pvUci: ["h7h8q"] });
  });

  it("parsea cotas inferior y superior", () => {
    expect(parseInfo("info depth 20 score cp 120 lowerbound pv e2e4")).toMatchObject({
      cp: 120,
      bound: "lower",
    });
    expect(parseInfo("info depth 20 score cp -80 upperbound pv d2d4")).toMatchObject({
      cp: -80,
      bound: "upper",
    });
  });

  it("parsea multipv mayor a uno", () => {
    const update = parseInfo("info depth 15 multipv 3 score cp -12 pv c2c4 e7e5");

    expect(update?.multipv).toBe(3);
    expect(update?.cp).toBe(-12);
  });

  it("ignora tokens desconocidos", () => {
    const update = parseInfo("info depth 10 currmove e2e4 currmovenumber 1 score cp 8 pv e2e4");

    expect(update?.depth).toBe(10);
    expect(update?.cp).toBe(8);
  });

  it("devuelve null si no es una línea de info", () => {
    expect(parseInfo("bestmove e2e4")).toBeNull();
    expect(parseInfo("uciok")).toBeNull();
  });

  it("tolera una línea de info sin datos", () => {
    expect(parseInfo("info")).toEqual({});
  });

  it("no rompe con valores inválidos", () => {
    const update = parseInfo("info depth x score cp y pv e2e4");

    expect(update).toEqual({ pvUci: ["e2e4"] });
  });

  it("conserva la pv completa", () => {
    const update = parseInfo(
      "info depth 30 score cp 2 pv e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1",
    );

    expect(update?.pvUci).toHaveLength(9);
  });
});

describe("parseBestMove", () => {
  it("extrae la jugada", () => {
    expect(parseBestMove("bestmove e2e4")).toBe("e2e4");
    expect(parseBestMove("bestmove e7e8q ponder d2d4")).toBe("e7e8q");
  });

  it("devuelve null cuando no hay jugada", () => {
    expect(parseBestMove("bestmove 0000")).toBeNull();
    expect(parseBestMove("bestmove (none)")).toBeNull();
    expect(parseBestMove("info depth 10")).toBeNull();
  });
});
