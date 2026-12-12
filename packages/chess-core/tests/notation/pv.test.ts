import { describe, expect, it } from "vitest";

import { pvToSan } from "../../src/notation/pv.js";

const INITIAL = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("pvToSan", () => {
  it("convierte una variante UCI a SAN", () => {
    expect(pvToSan(INITIAL, ["e2e4", "e7e5", "g1f3"])).toEqual(["e4", "e5", "Nf3"]);
  });

  it("corta en la primera jugada ilegal", () => {
    expect(pvToSan(INITIAL, ["e2e4", "e7e5", "e2e4"])).toEqual(["e4", "e5"]);
  });

  it("ignora una UCI malformada", () => {
    expect(pvToSan(INITIAL, ["e2e4", "zz"])).toEqual(["e4"]);
  });

  it("convierte una promoción", () => {
    const promotion = "8/P7/8/8/8/8/8/K6k w - - 0 1";
    expect(pvToSan(promotion, ["a7a8q"])).toEqual(["a8=Q+"]);
  });
});
