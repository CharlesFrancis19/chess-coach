import { buildReport, parseGame, type PositionEval } from "@hearty22/chess-core";

import { createAiGenerator } from "../src/modules/coach/generate.js";
import { runCoach } from "../src/modules/coach/service.js";

const PGN = `[Event "Eval fixture"]
[White "Blancas"]
[Black "Negras"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`;

const apiKey = process.env.COACH_API_KEY ?? "";
if (!apiKey) {
  console.error("Falta COACH_API_KEY. Exportala antes de correr el harness.");
  process.exit(1);
}

const provider = (process.env.COACH_PROVIDER ?? "deepseek") as
  "deepseek" | "openai" | "anthropic" | "google";
const model = process.env.COACH_MODEL ?? "deepseek-v4-flash";
const reasoning = (process.env.COACH_REASONING ?? "medium") as "low" | "medium" | "high";

const { plies } = parseGame(PGN);
const evals: Record<string, PositionEval> = {};
for (const ply of plies) {
  evals[ply.fenBefore] = { cp: 0 };
  evals[ply.fenAfter] = { cp: 0 };
}

const report = buildReport({
  pgn: PGN,
  evals,
  engine: { name: "fixture", version: "1", depth: 12 },
  now: new Date("2026-01-01T00:00:00.000Z"),
});

const result = await runCoach({
  report,
  plies: [1, 3, 5],
  question: "¿Por qué era mejor desarrollar una pieza?",
  language: "es",
  provider,
  model,
  reasoning,
  apiKey,
  generate: createAiGenerator(),
});

const total = result.answer.claims.reduce((sum, claim) => sum + claim.plies.length, 0);
const invalid = result.check.invalidPlies.length;
const rate = total === 0 ? 0 : (invalid / total) * 100;

console.log("Proveedor:", provider, "·", model, "·", reasoning);
console.log("Resumen:", result.answer.summary);
console.log("Claims:", result.answer.claims.length, "· citas:", total);
console.log("Citas inválidas:", invalid, `(${rate.toFixed(1)}%)`);
console.log("Reintentado:", result.retried);
if (!result.check.ok) {
  console.log("Detalle:", result.check.invalidPlies, result.check.claimsWithoutEvidence);
  process.exitCode = 1;
}
