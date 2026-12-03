import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError, z } from 'zod';
import { type ErrorReporter, noopErrorReporter, stripQuery } from '../lib/error-reporter.js';
import { HttpError } from '../lib/http-error.js';
import type { Logger } from '../lib/logger.js';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Recurso no encontrado' } });
};

/** Respuesta de error uniforme. Nunca expone stack traces ni detalles internos. */
export function createErrorHandler(
  logger: Logger,
  reporter: ErrorReporter = noopErrorReporter,
): ErrorRequestHandler {
  return (err: unknown, req, res, _next) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message } });
      return;
    }

    if (err instanceof ZodError) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Datos inválidos',
          issues: z.treeifyError(err),
        },
      });
      return;
    }

    // Errores de body-parser (JSON mal formado, body demasiado grande).
    if (isClientError(err)) {
      res.status(err.status).json({ error: { code: 'BAD_REQUEST', message: 'Petición inválida' } });
      return;
    }

    logger.error({ err }, 'Error no controlado');
    reporter.capture(err, {
      tags: { origen: 'api', metodo: req.method },
      // Sin la query: ahí pueden viajar tokens.
      extra: { ruta: stripQuery(req.originalUrl) },
      ...(req.auth && { userId: req.auth.user.id }),
    });
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Error interno' } });
  };
}

function isClientError(err: unknown): err is { status: number } {
  if (typeof err !== 'object' || err === null || !('status' in err)) return false;
  const { status } = err;
  return typeof status === 'number' && status >= 400 && status < 500;
}
