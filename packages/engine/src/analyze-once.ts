import type { Analyzer, AnalyzeOptions, EvalPoint } from "./types.js";

/** Consume el stream de análisis y devuelve el último punto (mayor profundidad). */
export async function analyzeOnce(
  analyzer: Analyzer,
  fen: string,
  options: AnalyzeOptions = {},
): Promise<EvalPoint | null> {
  let last: EvalPoint | null = null;
  for await (const point of analyzer.analyze(fen, options)) {
    last = point;
  }
  return last;
}
