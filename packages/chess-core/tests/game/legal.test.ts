import { describe, expect, it } from "vitest";

import { createGame } from "../../src/game/state.js";
import { destsFrom, legalMoves, needsPromotion } from "../../src/game/legal.js";

describe("legalMoves", () => {
  it("devuelve las veinte jugadas iniciales", () => {
    const moves = legalMoves(createGame());

    expect(moves).toHaveLength(20);
    expect(moves.every((move) => /^[a-h][1-8][a-h][1-8]$/.test(move.uci))).toBe(true);
    expect(moves.some((move) => move.uci === "e2e4")).toBe(true);
  });

  it("incluye las cuatro promociones", () => {
    const moves = legalMoves(createGame("8/P7/8/8/8/8/8/K6k w - - 0 1"));
    const promotions = moves.filter((move) => move.from === "a7" && move.to === "a8");

    expect(promotions.map((move) => move.promotion).sort()).toEqual(["b", "n", "q", "r"]);
    expect(promotions.map((move) => move.uci).sort()).toEqual(["a7a8b", "a7a8n", "a7a8q", "a7a8r"]);
  });

  it("no devuelve jugadas en una posición terminal", () => {
    const stalemate = createGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(legalMoves(stalemate)).toEqual([]);
  });
});

describe("destsFrom", () => {
  it("lista los destinos del peón de e2", () => {
    expect(destsFrom(createGame(), "e2").sort()).toEqual(["e3", "e4"]);
  });

  it("lista los destinos del caballo de g1", () => {
    expect(destsFrom(createGame(), "g1").sort()).toEqual(["f3", "h3"]);
  });

  it("devuelve vacío para una casilla inválida o sin pieza", () => {
    expect(destsFrom(createGame(), "z9")).toEqual([]);
    expect(destsFrom(createGame(), "e4")).toEqual([]);
  });
});

describe("needsPromotion", () => {
  it("detecta el peón que corona", () => {
    const game = createGame("8/P7/8/8/8/8/8/K6k w - - 0 1");
    expect(needsPromotion(game, "a7", "a8")).toBe(true);
  });

  it("no marca jugadas normales", () => {
    expect(needsPromotion(createGame(), "e2", "e4")).toBe(false);
    expect(needsPromotion(createGame(), "z9", "a1")).toBe(false);
  });
});
