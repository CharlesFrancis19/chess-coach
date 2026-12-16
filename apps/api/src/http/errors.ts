import { DomainError } from "@hearty22/chess-core";
import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";

/** Error HTTP con status y payload explícitos. */
export class HttpError extends Error {
  readonly statusCode: number;
  readonly issues: string[] | undefined;

  constructor(statusCode: number, message: string, issues?: string[]) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
    this.issues = issues;
  }
}

function fastifyStatus(error: unknown): number | null {
  const candidate = (error as { statusCode?: unknown } | null)?.statusCode;
  return typeof candidate === "number" ? candidate : null;
}

function clientErrorMessage(statusCode: number, fallback: string): string {
  switch (statusCode) {
    case 400:
      return "Solicitud inválida";
    case 413:
      return "El cuerpo es demasiado grande";
    case 415:
      return "Content-Type no soportado";
    case 429:
      return "Demasiadas solicitudes";
    default:
      return fallback;
  }
}

/** Unifica las respuestas de error de toda la API. */
export function registerErrorHandlers(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) => {
    void reply.code(404).send({ error: "Recurso no encontrado" });
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      void reply.code(error.statusCode).send({
        error: error.message,
        ...(error.issues && error.issues.length > 0 ? { issues: error.issues } : {}),
      });
      return;
    }

    if (error instanceof ZodError) {
      void reply.code(400).send({
        error: "Datos inválidos",
        issues: error.issues.map((issue) => issue.message),
      });
      return;
    }

    if (error instanceof DomainError) {
      void reply.code(400).send({ error: error.message });
      return;
    }

    const statusCode = fastifyStatus(error);
    if (statusCode !== null && statusCode >= 400 && statusCode < 500) {
      const message = error instanceof Error ? error.message : "Solicitud inválida";
      void reply.code(statusCode).send({ error: clientErrorMessage(statusCode, message) });
      return;
    }

    request.log.error({ err: error }, "unhandled error");
    void reply.code(500).send({ error: "Error interno del servidor" });
  });
}
