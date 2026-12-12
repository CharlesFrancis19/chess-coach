import { describe, expect, it } from "vitest";

import { DomainError, EvidenceError, MissingEvalError, PgnError } from "../../src/shared/errors.js";

describe("errores de dominio", () => {
  it("cada error expone un código estable", () => {
    expect(new PgnError("x").code).toBe("PGN_INVALID");
    expect(new MissingEvalError("x").code).toBe("MISSING_EVAL");
    expect(new EvidenceError("x").code).toBe("EVIDENCE_INVALID");
  });

  it("todos heredan de DomainError y de Error", () => {
    expect(new PgnError("x")).toBeInstanceOf(DomainError);
    expect(new PgnError("x")).toBeInstanceOf(Error);
    expect(new EvidenceError("x")).toBeInstanceOf(DomainError);
  });

  it("conserva el nombre de la clase concreta", () => {
    expect(new PgnError("x").name).toBe("PgnError");
    expect(new MissingEvalError("x").name).toBe("MissingEvalError");
  });

  it("conserva el mensaje", () => {
    expect(new PgnError("PGN roto").message).toBe("PGN roto");
  });
});
