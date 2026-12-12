/** Una línea principal devuelta por el motor. */
export interface EvalLine {
  multipv: number;
  /** Centipeones desde la perspectiva del lado que mueve. */
  cp?: number;
  /** Jugadas para mate, positivas si el lado que mueve da mate. */
  mate?: number;
  /** Variante principal en UCI. */
  pvUci: string[];
}

/** Una actualización de análisis en una profundidad. */
export interface EvalPoint {
  depth: number;
  seldepth?: number;
  lines: EvalLine[];
  nodes?: number;
  nps?: number;
  timeMs?: number;
}

export interface AnalyzeOptions {
  /** Profundidad fija. Si falta, se usa movetimeMs. */
  depth?: number;
  /** Tiempo máximo de búsqueda en milisegundos. */
  movetimeMs?: number;
  /** Cantidad de líneas principales. */
  multipv?: number;
  signal?: AbortSignal;
}

export interface BestMoveOptions {
  depth?: number;
  movetimeMs?: number;
  /** Skill Level de Stockfish, 0..20. */
  skill?: number;
}

export interface Analyzer {
  init(): Promise<void>;
  analyze(fen: string, options?: AnalyzeOptions): AsyncIterable<EvalPoint>;
  bestMove(fen: string, options?: BestMoveOptions): Promise<string>;
  dispose(): void;
}

/** Contrato mínimo del Worker, para poder inyectar un doble en tests. */
export interface WorkerMessageEvent {
  data: unknown;
}

export interface WorkerErrorEvent {
  message?: string;
}

export interface WorkerLike {
  postMessage(data: string): void;
  terminate(): void;
  onmessage: ((event: WorkerMessageEvent) => void) | null;
  onerror: ((event: WorkerErrorEvent) => void) | null;
}

export type WorkerFactory = () => WorkerLike;
