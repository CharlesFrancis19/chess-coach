import { describe, expect, it } from "vitest";

import { createGame, playSan } from "../../src/game/state.js";
import { exportPgn } from "../../src/notation/export-pgn.js";
import { parseGame } from "../../src/notation/parse-pgn.js";

const SCHOLARS_MATE = ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#"];

function scholarGame() {
  return SCHOLARS_MATE.reduce((state, san) => playSan(state, san), createGame());
}

describe("exportPgn", () => {
  it("serializa las jugadas y el resultado", () => {
    const game = scholarGame();
    const pgn = exportPgn({
      moves: game.moves,
      headers: { White: "Blancas", Black: "Negras" },
      result: game.result,
    });

    expect(pgn).toContain("1. e4 e5");
    expect(pgn).toContain("Qxf7#");
    expect(pgn).toContain("1-0");
    expect(pgn).toContain('[White "Blancas"]');
  });

  it("hace ida y vuelta sin perder jugadas", () => {
    const game = scholarGame();
    const pgn = exportPgn({ moves: game.moves, result: game.result });
    const reparsed = parseGame(pgn);

    expect(reparsed.plies.map((ply) => ply.san)).toEqual(game.moves.map((move) => move.san));
    expect(reparsed.meta.result).toBe("1-0");
  });

  it("serializa una partida sin jugadas", () => {
    const pgn = exportPgn({ moves: [], headers: { White: "A", Black: "B" }, result: "*" });
    const reparsed = parseGame(pgn);

    expect(reparsed.plies).toEqual([]);
    expect(reparsed.meta.result).toBe("*");
  });
});
