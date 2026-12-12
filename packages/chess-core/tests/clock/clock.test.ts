import { describe, expect, it } from "vitest";

import {
  createClock,
  isFlagged,
  pauseClock,
  remaining,
  startClock,
  switchTurn,
} from "../../src/clock/clock.js";
import { GameError } from "../../src/shared/errors.js";

const BLITZ = { initialMs: 300_000, incrementMs: 0 };
const INCREMENT = { initialMs: 300_000, incrementMs: 2_000 };

describe("createClock", () => {
  it("arranca detenido con el tiempo de ambos lados", () => {
    const clock = createClock(BLITZ);

    expect(clock).toEqual({
      whiteMs: 300_000,
      blackMs: 300_000,
      incrementMs: 0,
      running: null,
      lastTickAt: null,
      flagged: null,
    });
  });

  it("rechaza tiempos inválidos", () => {
    expect(() => createClock({ initialMs: 0, incrementMs: 0 })).toThrow(GameError);
    expect(() => createClock({ initialMs: 1000, incrementMs: -1 })).toThrow(GameError);
  });
});

describe("remaining", () => {
  it("descuenta solo al lado que corre", () => {
    const clock = startClock(createClock(BLITZ), "white", 1_000);

    expect(remaining(clock, "white", 3_000)).toBe(298_000);
    expect(remaining(clock, "black", 3_000)).toBe(300_000);
  });

  it("no suma tiempo si el reloj va para atrás", () => {
    const clock = startClock(createClock(BLITZ), "white", 5_000);

    expect(remaining(clock, "white", 4_000)).toBe(300_000);
  });

  it("se detiene en cero", () => {
    const clock = startClock(createClock({ initialMs: 1_000, incrementMs: 0 }), "white", 0);

    expect(remaining(clock, "white", 5_000)).toBe(0);
    expect(isFlagged(clock, "white", 5_000)).toBe(true);
  });
});

describe("switchTurn", () => {
  it("descuenta el tiempo consumido y suma el incremento al que movió", () => {
    const clock = startClock(createClock(INCREMENT), "white", 1_000);
    const next = switchTurn(clock, "black", 4_000);

    expect(next.whiteMs).toBe(299_000);
    expect(next.blackMs).toBe(300_000);
    expect(next.running).toBe("black");
    expect(next.lastTickAt).toBe(4_000);
  });

  it("acumula el incremento en jugadas sucesivas", () => {
    let clock = startClock(createClock(INCREMENT), "white", 0);
    clock = switchTurn(clock, "black", 3_000);
    clock = switchTurn(clock, "white", 5_000);

    expect(clock.whiteMs).toBe(299_000);
    expect(clock.blackMs).toBe(300_000);
    expect(clock.running).toBe("white");
  });

  it("marca bandera y no cambia de turno si se quedó sin tiempo", () => {
    let clock = startClock(createClock({ initialMs: 1_000, incrementMs: 0 }), "white", 0);
    clock = switchTurn(clock, "black", 1_500);

    expect(clock.flagged).toBe("white");
    expect(clock.running).toBeNull();
    expect(clock.whiteMs).toBe(0);
  });
});

describe("startClock", () => {
  it("no arranca un reloj ya marcado", () => {
    const flagged = startClock(createClock({ initialMs: 1_000, incrementMs: 0 }), "white", 0);
    const settled = switchTurn(flagged, "black", 2_000);
    const restarted = startClock(settled, "white", 3_000);

    expect(restarted.flagged).toBe("white");
    expect(restarted.running).toBeNull();
  });
});

describe("pauseClock", () => {
  it("descuenta lo consumido y congela el reloj", () => {
    const clock = startClock(createClock(BLITZ), "white", 0);
    const paused = pauseClock(clock, 10_000);

    expect(paused.whiteMs).toBe(290_000);
    expect(paused.running).toBeNull();
    expect(paused.lastTickAt).toBeNull();
    expect(remaining(paused, "white", 50_000)).toBe(290_000);
  });
});
