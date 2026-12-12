export type DomainErrorCode =
  | "PGN_INVALID"
  | "MISSING_EVAL"
  | "EVIDENCE_INVALID"
  | "ILLEGAL_MOVE"
  | "PROMOTION_REQUIRED"
  | "GAME_OVER"
  | "INVALID_POSITION";

/**
 * Error de dominio con código estable. El consumidor puede discriminar por
 * `code` sin acoplarse a la clase concreta.
 */
export class DomainError extends Error {
  readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class PgnError extends DomainError {
  constructor(message: string) {
    super("PGN_INVALID", message);
  }
}

export class MissingEvalError extends DomainError {
  constructor(message: string) {
    super("MISSING_EVAL", message);
  }
}

export class EvidenceError extends DomainError {
  constructor(message: string) {
    super("EVIDENCE_INVALID", message);
  }
}

/** Error de una partida viva. El `code` distingue jugada ilegal, promoción o partida terminada. */
export class GameError extends DomainError {
  constructor(
    code: "ILLEGAL_MOVE" | "PROMOTION_REQUIRED" | "GAME_OVER" | "INVALID_POSITION",
    message: string,
  ) {
    super(code, message);
  }
}
