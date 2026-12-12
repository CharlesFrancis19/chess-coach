import { describe, expect, it } from "vitest";

import { createGameFromPgn } from "../src/index.js";

const PGN = `[Event "Partida importada"]
[White "Ana"]
[Black "Beto"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;

describe("createGameFromPgn", () => {
  it("reconstruye la partida y conserva los headers", () => {
    const { game, meta } = createGameFromPgn(PGN);

    expect(game.status).toBe("imported");
    expect(game.result).toBe("1-0");
    expect(game.moves).toHaveLength(7);
    expect(game.moves[0]?.san).toBe("e4");
    expect(game.moves[6]?.san).toBe("Qxf7#");
    expect(game.fen).toContain(" b ");
    expect(meta.headers.White).toBe("Ana");
    expect(meta.headers.Black).toBe("Beto");
    expect(meta.white).toBe("Ana");
  });

  it("usa el resultado del tablero si el header dice *", () => {
    const pgn = PGN.replace('[Result "1-0"]', '[Result "*"]').replace(" 1-0", " *");
    const { game } = createGameFromPgn(pgn);

    expect(game.result).toBe("1-0");
  });

  it("soporta una posición inicial con FEN", () => {
    const pgn = `[SetUp "1"]
[FEN "8/8/8/8/8/8/P7/K6k w - - 0 1"]
[Result "*"]

1. Kb2 *`;
    const { game } = createGameFromPgn(pgn);

    expect(game.moves).toHaveLength(1);
    expect(game.moves[0]?.san).toBe("Kb2");
    expect(game.status).toBe("imported");
  });

  it("rechaza un PGN sin jugadas", () => {
    expect(() => createGameFromPgn('[Result "*"]\n\n*')).toThrow(/no contiene jugadas/);
  });

  it("rechaza una jugada ilegal", () => {
    expect(() => createGameFromPgn("1. e5 e4 *")).toThrow(/ilegal/i);
  });
});
