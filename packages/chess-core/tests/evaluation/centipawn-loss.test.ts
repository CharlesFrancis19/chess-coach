import { describe, expect, it } from "vitest";

import { classify, cpLoss } from "../../src/evaluation/centipawn-loss.js";

describe("cpLoss", () => {
  it("es 0 cuando blancas juegan la mejor", () => {
    expect(cpLoss({ evalBeforeCpWhite: 120, evalAfterCpWhite: 120, mover: "white" })).toBe(0);
  });

  it("es 0 cuando negras juegan la mejor", () => {
    expect(cpLoss({ evalBeforeCpWhite: -120, evalAfterCpWhite: -120, mover: "black" })).toBe(0);
  });

  it("mide la caída desde la perspectiva del que movió", () => {
    // Blancas tenían +200 y quedan en +50: perdió 150.
    expect(cpLoss({ evalBeforeCpWhite: 200, evalAfterCpWhite: 50, mover: "white" })).toBe(150);
    // Negras tenían -200 (bueno para ellas) y quedan en -50: perdió 150.
    expect(cpLoss({ evalBeforeCpWhite: -200, evalAfterCpWhite: -50, mover: "black" })).toBe(150);
  });

  it("nunca es negativa: mejorar no genera pérdida", () => {
    expect(cpLoss({ evalBeforeCpWhite: 50, evalAfterCpWhite: 300, mover: "white" })).toBe(0);
    expect(cpLoss({ evalBeforeCpWhite: -50, evalAfterCpWhite: -300, mover: "black" })).toBe(0);
  });

  it("trata el mate disponible como una evaluación enorme", () => {
    const loss = cpLoss({
      evalBeforeCpWhite: 9990,
      evalAfterCpWhite: 200,
      mover: "white",
    });
    expect(loss).toBeGreaterThan(100);
  });
});

describe("classify", () => {
  it("marca la jugada del motor como best", () => {
    expect(classify({ loss: 0, playedBest: true })).toBe("best");
    expect(classify({ loss: 15, playedBest: true })).toBe("best");
  });

  it("respeta los umbrales por defecto", () => {
    expect(classify({ loss: 0 })).toBe("good");
    expect(classify({ loss: 19 })).toBe("good");
    expect(classify({ loss: 20 })).toBe("inaccuracy");
    expect(classify({ loss: 49 })).toBe("inaccuracy");
    expect(classify({ loss: 50 })).toBe("mistake");
    expect(classify({ loss: 99 })).toBe("mistake");
    expect(classify({ loss: 100 })).toBe("blunder");
    expect(classify({ loss: 900 })).toBe("blunder");
  });

  it("acepta umbrales propios", () => {
    const thresholds = { inaccuracy: 10, mistake: 30, blunder: 60 };
    expect(classify({ loss: 15, thresholds })).toBe("inaccuracy");
    expect(classify({ loss: 40, thresholds })).toBe("mistake");
    expect(classify({ loss: 80, thresholds })).toBe("blunder");
  });

  it("no marca best si el motor dio otra jugada", () => {
    expect(classify({ loss: 0, playedBest: false })).toBe("good");
  });
});
