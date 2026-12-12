import { describe, expect, it } from "vitest";

import { createGame, flagOnTime, playSan, playUci, resign } from "../../src/game/state.js";
import { GameError } from "../../src/shared/errors.js";

const SCHOLARS_MATE = ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#"];

function playAll(sans: string[]) {
  return sans.reduce((state, san) => playSan(state, san), createGame());
}

describe("createGame", () => {
  it("arranca desde la posición inicial", () => {
    const game = createGame();

    expect(game.fen).toContain("rnbqkbnr/pppppppp");
    expect(game.moves).toEqual([]);
    expect(game.status).toBe("active");
    expect(game.result).toBe("*");
  });

  it("detecta una posición terminal al crearla", () => {
    // Mate del pastor consumado.
    const mate = playAll(SCHOLARS_MATE);
    const replayed = createGame(mate.fen);

    expect(replayed.status).toBe("checkmate");
    expect(replayed.result).toBe("1-0");

    // Ahogado: rey negro en h8 sin movimientos y sin jaque.
    const stalemate = createGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(stalemate.status).toBe("stalemate");
    expect(stalemate.result).toBe("1/2-1/2");

    // Material insuficiente: solo reyes.
    const draw = createGame("8/8/8/8/8/8/8/K6k w - - 0 1");
    expect(draw.status).toBe("draw");
    expect(draw.result).toBe("1/2-1/2");
  });
});

describe("playUci", () => {
  it("registra la jugada con color, número, SAN y FEN", () => {
    const game = playUci(createGame(), "e2e4");

    expect(game.moves).toHaveLength(1);
    expect(game.moves[0]).toMatchObject({
      ply: 0,
      moveNumber: 1,
      color: "white",
      san: "e4",
      uci: "e2e4",
    });
    expect(game.moves[0]?.fenBefore).toContain("rnbqkbnr/pppppppp");
    expect(game.moves[0]?.fenAfter).not.toBe(game.moves[0]?.fenBefore);
  });

  it("alterna el turno", () => {
    const game = playUci(playUci(createGame(), "e2e4"), "e7e5");

    expect(game.moves.map((move) => move.color)).toEqual(["white", "black"]);
    expect(game.moves[1]?.moveNumber).toBe(1);
  });

  it("rechaza una jugada ilegal con código", () => {
    expect.assertions(2);
    try {
      playUci(createGame(), "e2e5");
    } catch (error) {
      expect(error).toBeInstanceOf(GameError);
      expect(error).toMatchObject({ code: "ILLEGAL_MOVE" });
    }
  });

  it("rechaza una UCI malformada", () => {
    expect(() => playUci(createGame(), "xyz")).toThrow(GameError);
  });

  it("exige promoción y acepta la pieza elegida", () => {
    const game = createGame("8/P7/8/8/8/8/8/K6k w - - 0 1");

    expect.assertions(3);
    try {
      playUci(game, "a7a8");
    } catch (error) {
      expect(error).toMatchObject({ code: "PROMOTION_REQUIRED" });
    }

    const promoted = playUci(game, "a7a8q");
    expect(promoted.moves[0]?.uci).toBe("a7a8q");
    expect(promoted.moves[0]?.san).toContain("=Q");
  });

  it("no permite jugar con la partida terminada", () => {
    const finished = playAll(SCHOLARS_MATE);

    expect.assertions(1);
    try {
      playUci(finished, "a7a6");
    } catch (error) {
      expect(error).toMatchObject({ code: "GAME_OVER" });
    }
  });
});

describe("playSan", () => {
  it("reconoce el mate y fija el resultado", () => {
    const game = playAll(SCHOLARS_MATE);

    expect(game.status).toBe("checkmate");
    expect(game.result).toBe("1-0");
    expect(game.moves.at(-1)?.san).toBe("Qxf7#");
  });

  it("permite enrocar", () => {
    const game = playAll(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O"]);

    expect(game.moves.at(-1)?.san).toBe("O-O");
    expect(game.status).toBe("active");
  });

  it("rechaza SAN ilegal", () => {
    expect(() => playSan(createGame(), "Qh5")).toThrow(GameError);
  });
});

describe("resign y flagOnTime", () => {
  it("abandonar da la victoria al rival", () => {
    const game = resign(createGame(), "white");

    expect(game.status).toBe("resigned");
    expect(game.result).toBe("0-1");
    expect(game.resignedBy).toBe("white");
  });

  it("quedarse sin tiempo da la victoria al rival", () => {
    const game = flagOnTime(createGame(), "black");

    expect(game.status).toBe("timeout");
    expect(game.result).toBe("1-0");
    expect(game.flaggedBy).toBe("black");
  });

  it("no permite abandonar dos veces", () => {
    const game = resign(createGame(), "white");
    expect(() => resign(game, "white")).toThrow(GameError);
  });
});
