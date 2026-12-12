import { WasmAnalyzer, type WorkerLike } from "@hearty22/chess-engine";

export const ENGINE_WORKER_PATH = "engine/stockfish-19-lite-single.js";

/** Crea el analizador apuntando al binario servido desde `public/engine`. */
export function createAnalyzer(): WasmAnalyzer {
  const url = `${import.meta.env.BASE_URL}${ENGINE_WORKER_PATH}`;
  return new WasmAnalyzer({
    name: "stockfish-19-lite",
    createWorker: () => new Worker(url) as unknown as WorkerLike,
  });
}
