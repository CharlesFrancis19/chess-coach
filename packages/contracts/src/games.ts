import { z } from "zod";

import { engineInfoSchema, gameReportSchema } from "./report.js";

const isoDate = z
  .string()
  .max(64)
  .refine((value) => !Number.isNaN(Date.parse(value)), "Fecha inválida");

export const savedResultSchema = z.enum(["1-0", "0-1", "1/2-1/2", "*"]);
export const gameIdSchema = z.uuid();

export const gameInputSchema = z.object({
  id: gameIdSchema,
  pgn: z.string().min(1).max(50_000),
  result: savedResultSchema,
  levelId: z.string().min(1).max(32),
  timeControlId: z.string().min(1).max(32),
  playerColor: z.enum(["white", "black"]),
  moveCount: z.number().int().min(0).max(1000),
  createdAt: isoDate,
  finishedAt: isoDate,
});

export const gameRecordSchema = gameInputSchema;

export const remoteGameSchema = gameRecordSchema.extend({
  hasReport: z.boolean(),
});

export const gamesResponseSchema = z.object({
  games: z.array(remoteGameSchema),
});

export const gameResponseSchema = z.object({
  game: gameRecordSchema,
});

export const gameReportResponseSchema = z.object({
  report: gameReportSchema,
  engine: engineInfoSchema,
  createdAt: isoDate,
});

export type SavedResult = z.infer<typeof savedResultSchema>;
export type GameInput = z.infer<typeof gameInputSchema>;
export type GameRecord = z.infer<typeof gameRecordSchema>;
export type RemoteGame = z.infer<typeof remoteGameSchema>;
export type GamesResponse = z.infer<typeof gamesResponseSchema>;
export type GameResponse = z.infer<typeof gameResponseSchema>;
export type GameReportResponse = z.infer<typeof gameReportResponseSchema>;
