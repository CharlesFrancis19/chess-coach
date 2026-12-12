export type EngineErrorCode = "ENGINE_ERROR" | "ENGINE_TIMEOUT" | "UNKNOWN_LEVEL" | "ABORTED";

/** Error del adaptador de motor. El `code` permite reaccionar sin mirar el mensaje. */
export class EngineError extends Error {
  readonly code: EngineErrorCode;

  constructor(code: EngineErrorCode, message: string) {
    super(message);
    this.name = "EngineError";
    this.code = code;
  }
}
