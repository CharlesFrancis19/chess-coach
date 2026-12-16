import { z } from "zod";

const isoDate = z
  .string()
  .max(64)
  .refine((value) => !Number.isNaN(Date.parse(value)), "Fecha inválida");

export const colorSchema = z.enum(["white", "black"]);
export const phaseSchema = z.enum(["opening", "middlegame", "endgame"]);
export const classificationSchema = z.enum(["best", "good", "inaccuracy", "mistake", "blunder"]);

export const engineInfoSchema = z.object({
  name: z.string().min(1).max(100),
  version: z.string().min(1).max(100),
  depth: z.number().int().min(1).max(100),
  deepDepth: z.number().int().min(1).max(100).optional(),
});

export const gameMetaSchema = z.object({
  headers: z.record(z.string().max(100), z.string().max(5000)),
  result: z.string().max(16),
  plies: z.number().int().min(0).max(1000),
  white: z.string().max(200).optional(),
  black: z.string().max(200).optional(),
});

export const plyAnalysisSchema = z.object({
  ply: z.number().int().min(0).max(1000),
  moveNumber: z.number().int().min(1).max(600),
  color: colorSchema,
  san: z.string().min(1).max(32),
  uci: z.string().min(1).max(16),
  fenBefore: z.string().min(1).max(200),
  fenAfter: z.string().min(1).max(200),
  phase: phaseSchema,
  evalBefore: z.number().finite(),
  evalAfter: z.number().finite(),
  cpLoss: z.number().finite().min(0),
  classification: classificationSchema,
  bestUci: z.string().min(1).max(16).optional(),
  bestLineSan: z.array(z.string().min(1).max(32)).max(64),
  mateBefore: z.number().int().min(-100).max(100).optional(),
});

export const accuracyMetricsSchema = z.object({
  accuracy: z.number().finite().min(0).max(100),
  acpl: z.number().finite().min(0),
  moves: z.number().int().min(0).max(1000),
});

export const gameMetricsSchema = z.object({
  white: accuracyMetricsSchema,
  black: accuracyMetricsSchema,
});

export const weaknessTagSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(200),
  plies: z.array(z.number().int().min(0).max(1000)).max(400),
  count: z.number().int().min(0).max(400),
});

/** Reporte completo que la web guarda en el servidor (hasta 400 plies). */
export const gameReportSchema = z.object({
  version: z.literal(1),
  engine: engineInfoSchema,
  game: gameMetaSchema,
  plies: z.array(plyAnalysisSchema).max(400),
  metrics: gameMetricsSchema,
  weaknesses: z.array(weaknessTagSchema).max(100),
  generatedAt: isoDate,
});

/** Reporte aceptado por el coach: entre 1 y 200 plies. */
export const coachReportSchema = gameReportSchema.refine(
  (report) => report.plies.length >= 1 && report.plies.length <= 200,
  { message: "El reporte debe tener entre 1 y 200 jugadas" },
);

export type GameReportContract = z.infer<typeof gameReportSchema>;
