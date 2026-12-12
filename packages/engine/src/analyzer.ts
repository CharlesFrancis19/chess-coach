import { AsyncQueue } from "./async-queue.js";
import { EngineError } from "./errors.js";
import { parseBestMove, parseInfo, type InfoUpdate } from "./uci.js";
import type {
  Analyzer,
  AnalyzeOptions,
  BestMoveOptions,
  EvalLine,
  EvalPoint,
  WorkerFactory,
  WorkerLike,
} from "./types.js";

interface LineWaiter {
  test: (line: string) => boolean;
  resolve: () => void;
  reject: (error: Error) => void;
  timer?: ReturnType<typeof setTimeout>;
}

interface SearchJob {
  onInfo: (update: InfoUpdate) => void;
  finish: (move: string | null) => void;
  fail: (error: Error) => void;
}

export interface WasmAnalyzerOptions {
  createWorker: WorkerFactory;
  /** Nombre reportado en el reporte, por ejemplo "stockfish". */
  name?: string;
  /** Tiempo máximo para el handshake UCI. */
  initTimeoutMs?: number;
  /** Margen extra antes de declarar timeout en una búsqueda con movetime. */
  graceMs?: number;
}

/**
 * Adaptador UCI sobre un Worker. Serializa las búsquedas, convierte las líneas
 * `info` en un `AsyncIterable` y permite cancelar con `AbortSignal`.
 */
export class WasmAnalyzer implements Analyzer {
  readonly name: string;

  private readonly createWorker: WorkerFactory;
  private readonly initTimeoutMs: number;
  private readonly graceMs: number;

  private worker: WorkerLike | null = null;
  private ready = false;
  private initPromise: Promise<void> | null = null;
  private waiters: LineWaiter[] = [];
  private job: SearchJob | null = null;
  private lock: Promise<void> = Promise.resolve();
  private multipv = 1;
  private skill = 20;

  constructor(options: WasmAnalyzerOptions) {
    this.createWorker = options.createWorker;
    this.name = options.name ?? "stockfish";
    this.initTimeoutMs = options.initTimeoutMs ?? 10_000;
    this.graceMs = options.graceMs ?? 5_000;
  }

  async init(): Promise<void> {
    if (this.ready) {
      return;
    }
    if (!this.initPromise) {
      this.initPromise = this.doInit().catch((error: unknown) => {
        this.initPromise = null;
        throw error;
      });
    }
    return this.initPromise;
  }

  async *analyze(fen: string, options: AnalyzeOptions = {}): AsyncIterable<EvalPoint> {
    const signal = options.signal;
    if (signal?.aborted) {
      throw new EngineError("ABORTED", "Búsqueda cancelada");
    }

    await this.init();
    const release = await this.acquire();

    const queue = new AsyncQueue<EvalPoint>();
    const lines = new Map<number, EvalLine>();
    let depth = 0;
    let seldepth: number | undefined;
    let nodes: number | undefined;
    let nps: number | undefined;
    let timeMs: number | undefined;

    const onInfo = (update: InfoUpdate) => {
      if (update.depth !== undefined) {
        depth = update.depth;
      }
      if (update.seldepth !== undefined) {
        seldepth = update.seldepth;
      }
      if (update.nodes !== undefined) {
        nodes = update.nodes;
      }
      if (update.nps !== undefined) {
        nps = update.nps;
      }
      if (update.timeMs !== undefined) {
        timeMs = update.timeMs;
      }

      if ((update.cp === undefined && update.mate === undefined) || !update.pvUci?.length) {
        return;
      }

      const line: EvalLine = { multipv: update.multipv ?? 1, pvUci: update.pvUci };
      if (update.cp !== undefined) {
        line.cp = update.cp;
      }
      if (update.mate !== undefined) {
        line.mate = update.mate;
      }
      lines.set(line.multipv, line);

      const point: EvalPoint = {
        depth,
        lines: [...lines.values()].sort((left, right) => left.multipv - right.multipv),
      };
      if (seldepth !== undefined) {
        point.seldepth = seldepth;
      }
      if (nodes !== undefined) {
        point.nodes = nodes;
      }
      if (nps !== undefined) {
        point.nps = nps;
      }
      if (timeMs !== undefined) {
        point.timeMs = timeMs;
      }
      queue.push(point);
    };

    const onAbort = () => this.stop();
    signal?.addEventListener("abort", onAbort);

    try {
      this.applyOptions(options.multipv ?? 1, 20);
      this.post(`position fen ${fen}`);
      const go =
        options.depth !== undefined
          ? `go depth ${options.depth}`
          : `go movetime ${options.movetimeMs ?? 1000}`;
      const done = this.run(go, onInfo, null);
      void done.then(
        () => queue.end(),
        (error: Error) => queue.fail(error),
      );

      for await (const point of queue) {
        yield point;
      }
    } finally {
      signal?.removeEventListener("abort", onAbort);
      if (this.job) {
        this.stop();
      }
      release();
    }
  }

  async bestMove(fen: string, options: BestMoveOptions = {}): Promise<string> {
    await this.init();
    const release = await this.acquire();

    try {
      this.applyOptions(1, options.skill ?? 20);
      this.post(`position fen ${fen}`);

      const movetime = options.movetimeMs;
      const go =
        options.depth !== undefined
          ? `go depth ${options.depth}`
          : `go movetime ${movetime ?? 500}`;
      const timeout = options.depth === undefined ? (movetime ?? 500) + this.graceMs : null;

      const move = await this.run(go, () => undefined, timeout);
      if (!move) {
        throw new EngineError("ENGINE_ERROR", "El motor no devolvió una jugada");
      }
      return move;
    } finally {
      release();
    }
  }

  dispose(): void {
    this.failAll(new EngineError("ENGINE_ERROR", "El motor fue liberado"));
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.initPromise = null;
  }

  private async doInit(): Promise<void> {
    const worker = this.createWorker();
    this.worker = worker;
    worker.onmessage = (event) => this.handleLine(String(event.data));
    worker.onerror = (event) =>
      this.failAll(new EngineError("ENGINE_ERROR", event.message ?? "El motor falló"));

    const uciOk = this.waitFor((line) => line === "uciok", this.initTimeoutMs, "uciok");
    worker.postMessage("uci");
    await uciOk;

    const readyOk = this.waitFor((line) => line === "readyok", this.initTimeoutMs, "readyok");
    worker.postMessage("isready");
    await readyOk;

    this.ready = true;
  }

  private handleLine(line: string): void {
    for (const waiter of [...this.waiters]) {
      if (waiter.test(line)) {
        this.waiters = this.waiters.filter((candidate) => candidate !== waiter);
        waiter.resolve();
      }
    }

    const job = this.job;
    if (!job) {
      return;
    }

    if (line.startsWith("info")) {
      const update = parseInfo(line);
      if (update) {
        job.onInfo(update);
      }
      return;
    }

    if (line.startsWith("bestmove")) {
      job.finish(parseBestMove(line));
    }
  }

  private run(
    go: string,
    onInfo: (update: InfoUpdate) => void,
    timeoutMs: number | null,
  ): Promise<string | null> {
    return new Promise<string | null>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | null = null;

      const job: SearchJob = {
        onInfo,
        finish: (move) => {
          if (timer) {
            clearTimeout(timer);
          }
          this.job = null;
          resolve(move);
        },
        fail: (error) => {
          if (timer) {
            clearTimeout(timer);
          }
          this.job = null;
          reject(error);
        },
      };

      if (timeoutMs !== null) {
        timer = setTimeout(() => {
          this.stop();
          job.fail(new EngineError("ENGINE_TIMEOUT", `El motor no respondió en ${timeoutMs} ms`));
        }, timeoutMs);
      }

      this.job = job;
      this.post(go);
    });
  }

  private waitFor(
    test: (line: string) => boolean,
    timeoutMs: number,
    label: string,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const waiter: LineWaiter = {
        test,
        resolve: () => {
          if (waiter.timer) {
            clearTimeout(waiter.timer);
          }
          resolve();
        },
        reject: (error) => {
          if (waiter.timer) {
            clearTimeout(waiter.timer);
          }
          reject(error);
        },
      };

      waiter.timer = setTimeout(() => {
        this.waiters = this.waiters.filter((candidate) => candidate !== waiter);
        reject(
          new EngineError("ENGINE_TIMEOUT", `El motor no respondió "${label}" en ${timeoutMs} ms`),
        );
      }, timeoutMs);

      this.waiters.push(waiter);
    });
  }

  private failAll(error: Error): void {
    for (const waiter of this.waiters.splice(0)) {
      waiter.reject(error);
    }
    this.job?.fail(error);
    this.job = null;
    this.ready = false;
  }

  private applyOptions(multipv: number, skill: number): void {
    if (this.multipv !== multipv) {
      this.post(`setoption name MultiPV value ${multipv}`);
      this.multipv = multipv;
    }
    if (this.skill !== skill) {
      this.post(`setoption name Skill Level value ${skill}`);
      this.skill = skill;
    }
  }

  private stop(): void {
    if (this.job) {
      this.worker?.postMessage("stop");
    }
  }

  private post(command: string): void {
    if (!this.worker) {
      throw new EngineError("ENGINE_ERROR", "El motor no está inicializado");
    }
    this.worker.postMessage(command);
  }

  /** Cola de un solo carril: una búsqueda a la vez. */
  private async acquire(): Promise<() => void> {
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const previous = this.lock;
    this.lock = previous.then(() => current);
    await previous;
    return release;
  }
}
