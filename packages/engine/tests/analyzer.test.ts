import { describe, expect, it } from "vitest";

import { WasmAnalyzer } from "../src/analyzer.js";
import type { WorkerErrorEvent, WorkerLike, WorkerMessageEvent } from "../src/types.js";

class FakeWorker implements WorkerLike {
  onmessage: ((event: WorkerMessageEvent) => void) | null = null;
  onerror: ((event: WorkerErrorEvent) => void) | null = null;

  readonly commands: string[] = [];
  terminated = false;
  private handler: ((command: string) => void) | null = null;

  postMessage(data: string): void {
    this.commands.push(data);
    this.handler?.(data);
  }

  terminate(): void {
    this.terminated = true;
  }

  emit(line: string): void {
    this.onmessage?.({ data: line });
  }

  fail(message: string): void {
    this.onerror?.({ message });
  }

  respond(handler: (command: string) => void): void {
    this.handler = handler;
  }
}

function handshake(worker: FakeWorker): void {
  worker.respond((command) => {
    if (command === "uci") {
      worker.emit("uciok");
    } else if (command === "isready") {
      worker.emit("readyok");
    }
  });
}

function makeAnalyzer(worker: FakeWorker, initTimeoutMs = 200): WasmAnalyzer {
  return new WasmAnalyzer({
    createWorker: () => worker,
    initTimeoutMs,
    graceMs: 50,
  });
}

const FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("WasmAnalyzer", () => {
  it("hace el handshake UCI una sola vez", async () => {
    const worker = new FakeWorker();
    handshake(worker);
    const analyzer = makeAnalyzer(worker);

    await analyzer.init();
    await analyzer.init();

    expect(worker.commands).toEqual(["uci", "isready"]);
  });

  it("streamea las líneas de análisis y termina con bestmove", async () => {
    const worker = new FakeWorker();
    worker.respond((command) => {
      if (command === "uci") {
        worker.emit("uciok");
      } else if (command === "isready") {
        worker.emit("readyok");
      } else if (command === "go depth 12") {
        worker.emit(
          "info depth 12 seldepth 18 multipv 1 score cp 34 nodes 1000 nps 50000 time 20 pv e2e4 e7e5",
        );
        worker.emit(
          "info depth 12 seldepth 18 multipv 2 score mate 3 nodes 1100 nps 50000 time 22 pv d2d4 d7d5",
        );
        worker.emit("bestmove e2e4");
      }
    });
    const analyzer = makeAnalyzer(worker);
    const points = [];

    for await (const point of analyzer.analyze(FEN, { depth: 12, multipv: 2 })) {
      points.push(point);
    }

    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({ depth: 12, seldepth: 18, nodes: 1000, timeMs: 20 });
    expect(points[0]?.lines[0]).toMatchObject({ multipv: 1, cp: 34 });
    expect(points[1]?.lines).toHaveLength(2);
    expect(points[1]?.lines[1]).toMatchObject({ multipv: 2, mate: 3 });
    expect(worker.commands).toContain("setoption name MultiPV value 2");
    expect(worker.commands).toContain("go depth 12");
  });

  it("cancela con AbortSignal y manda stop", async () => {
    const worker = new FakeWorker();
    worker.respond((command) => {
      if (command === "uci") {
        worker.emit("uciok");
      } else if (command === "isready") {
        worker.emit("readyok");
      } else if (command.startsWith("go depth")) {
        worker.emit("info depth 10 multipv 1 score cp 10 pv e2e4");
      } else if (command === "stop") {
        worker.emit("bestmove e2e4");
      }
    });
    const analyzer = makeAnalyzer(worker);
    const controller = new AbortController();
    const iterator = analyzer
      .analyze(FEN, { depth: 20, signal: controller.signal })
      [Symbol.asyncIterator]();

    const first = await iterator.next();
    expect(first.done).toBe(false);

    controller.abort();

    const second = await iterator.next();
    expect(second.done).toBe(true);
    expect(worker.commands).toContain("stop");
  });

  it("devuelve la mejor jugada y aplica el skill del nivel", async () => {
    const worker = new FakeWorker();
    worker.respond((command) => {
      if (command === "uci") {
        worker.emit("uciok");
      } else if (command === "isready") {
        worker.emit("readyok");
      } else if (command.startsWith("go movetime")) {
        worker.emit("bestmove e2e4");
      }
    });
    const analyzer = makeAnalyzer(worker);

    const move = await analyzer.bestMove(FEN, { movetimeMs: 500, skill: 6 });

    expect(move).toBe("e2e4");
    expect(worker.commands).toContain("setoption name Skill Level value 6");
    expect(worker.commands).toContain("go movetime 500");
  });

  it("rechaza cuando el motor no devuelve jugada", async () => {
    const worker = new FakeWorker();
    worker.respond((command) => {
      if (command === "uci") {
        worker.emit("uciok");
      } else if (command === "isready") {
        worker.emit("readyok");
      } else if (command.startsWith("go movetime")) {
        worker.emit("bestmove 0000");
      }
    });
    const analyzer = makeAnalyzer(worker);

    await expect(analyzer.bestMove(FEN, { movetimeMs: 100 })).rejects.toMatchObject({
      code: "ENGINE_ERROR",
    });
  });

  it("propaga el error del Worker", async () => {
    const worker = new FakeWorker();
    handshake(worker);
    const analyzer = makeAnalyzer(worker);
    await analyzer.init();

    worker.respond((command) => {
      if (command.startsWith("go movetime")) {
        worker.fail("boom");
      }
    });

    await expect(analyzer.bestMove(FEN, { movetimeMs: 100 })).rejects.toMatchObject({
      code: "ENGINE_ERROR",
    });
  });

  it("falla si el handshake no responde", async () => {
    const worker = new FakeWorker();
    const analyzer = makeAnalyzer(worker, 20);

    await expect(analyzer.init()).rejects.toMatchObject({ code: "ENGINE_TIMEOUT" });
  });

  it("libera el Worker al disponer", async () => {
    const worker = new FakeWorker();
    handshake(worker);
    const analyzer = makeAnalyzer(worker);
    await analyzer.init();

    analyzer.dispose();

    expect(worker.terminated).toBe(true);
  });
});

describe("analyzeOnce", () => {
  it("devuelve el último punto del stream", async () => {
    const worker = new FakeWorker();
    worker.respond((command) => {
      if (command === "uci") {
        worker.emit("uciok");
      } else if (command === "isready") {
        worker.emit("readyok");
      } else if (command.startsWith("go depth")) {
        worker.emit("info depth 10 multipv 1 score cp 20 pv e2e4");
        worker.emit("info depth 12 multipv 1 score cp 45 pv d2d4");
        worker.emit("bestmove d2d4");
      }
    });
    const analyzer = makeAnalyzer(worker);
    const { analyzeOnce } = await import("../src/analyze-once.js");

    const point = await analyzeOnce(analyzer, FEN, { depth: 12 });

    expect(point?.depth).toBe(12);
    expect(point?.lines[0]?.cp).toBe(45);
  });
});
