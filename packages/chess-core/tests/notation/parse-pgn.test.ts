import { Chess } from "chessops/chess";
import { describe, expect, it } from "vitest";

import { PgnError } from "../../src/shared/errors.js";
import { parseGame } from "../../src/notation/parse-pgn.js";
import { nonPawnMaterial, phaseFor } from "../../src/notation/phase.js";
import { SCHOLARS_MATE } from "../support/fixtures.js";

describe("parseGame", () => {
  it("recorre la línea principal con color, número y FEN por jugada", () => {
    const { plies, meta } = parseGame(SCHOLARS_MATE);

    expect(meta.result).toBe("1-0");
    expect(meta.white).toBe("Blancas");
    expect(meta.black).toBe("Negras");
    expect(plies).toHaveLength(7);

    expect(plies[0]).toMatchObject({
      ply: 0,
      moveNumber: 1,
      color: "white",
      san: "e4",
      uci: "e2e4",
    });
    expect(plies[1]).toMatchObject({
      ply: 1,
      moveNumber: 1,
      color: "black",
      san: "e5",
      uci: "e7e5",
    });
    expect(plies[2]).toMatchObject({ ply: 2, moveNumber: 2, color: "white", san: "Bc4" });
    expect(plies[6]).toMatchObject({ ply: 6, moveNumber: 4, color: "white", san: "Qxf7#" });
  });

  it("encadena el FEN de salida de una jugada con el de entrada de la siguiente", () => {
    const { plies } = parseGame(SCHOLARS_MATE);

    for (let index = 1; index < plies.length; index += 1) {
      expect(plies[index]?.fenBefore).toBe(plies[index - 1]?.fenAfter);
    }
    expect(plies[0]?.fenBefore).toContain("rnbqkbnr/pppppppp");
  });

  it("termina en una posición de mate", () => {
    const { plies } = parseGame(SCHOLARS_MATE);
    const last = plies.at(-1);

    expect(last?.fenAfter).toContain("k");
    expect(last?.san.endsWith("#")).toBe(true);
  });

  it("asigna fases por jugada y material", () => {
    const { plies } = parseGame(SCHOLARS_MATE);
    expect(plies.every((ply) => ply.phase === "opening")).toBe(true);

    expect(phaseFor(0, 50)).toBe("opening");
    expect(phaseFor(40, 50)).toBe("middlegame");
    expect(phaseFor(40, 12)).toBe("endgame");
  });

  it("cuenta solo material no peatonal", () => {
    // 2 damas (18) + 4 torres (20) + 4 alfiles (12) + 4 caballos (12).
    expect(nonPawnMaterial(Chess.default())).toBe(62);
  });

  it("rechaza una jugada ilegal en lugar de inventar el resto", () => {
    expect(() => parseGame("1. e4 e5 2. Bh6")).toThrow(PgnError);
  });

  it("rechaza un PGN vacío", () => {
    expect(() => parseGame("")).toThrow(PgnError);
  });
});
