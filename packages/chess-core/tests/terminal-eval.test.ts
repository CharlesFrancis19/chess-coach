import { describe, expect, it } from "vitest";

import { terminalEval } from "../src/index.js";

describe("terminalEval", () => {
  it("marca mate para el lado que está en jaque mate", () => {
    const fen = "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4";
    expect(terminalEval(fen)).toEqual({ cp: -10000 });
  });

  it("marca tablas por ahogado", () => {
    const fen = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";
    expect(terminalEval(fen)).toEqual({ cp: 0 });
  });

  it("devuelve null en una posición normal", () => {
    expect(terminalEval("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")).toBeNull();
  });
});
