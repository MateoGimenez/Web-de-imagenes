import { clientErrorReportSchema, type ClientErrorReport } from '@app/shared';
import { Router } from 'express';
import type { ErrorReporter } from '../lib/error-reporter.js';
import type { Logger } from '../lib/logger.js';
import type { RateLimiters } from '../middlewares/rate-limit.js';

export interface ClientErrorsDeps {
  logger: Logger;
  reporter: ErrorReporter;
  limits: RateLimiters;
}

/** Rearma el error del navegador para que Sentry lo agrupe y muestre su stack. */
export function toBrowserError(report: ClientErrorReport): Error {
  const error = new Error(report.message);
  error.name = 'ErrorDelNavegador';
  if (report.stack) error.stack = report.stack;
  return error;
}

/**
 * POST /api/client-errors: la web avisa de errores que pasaron en el navegador.
 * Pasa por CSRF (como todo POST) y tiene rate limit por IP. Responde 204 sin cuerpo.
 */
export function clientErrorsRouter({ logger, reporter, limits }: ClientErrorsDeps): Router {
  const router = Router();

  router.post('/', limits.byIp('clientErrorsPerIp'), (req, res) => {
    const report = clientErrorReportSchema.parse(req.body);
    const userId = req.auth?.user.id;

    logger.warn(
      { clientError: { kind: report.kind, message: report.message, path: report.path }, userId },
      'Error en el navegador',
    );
    reporter.capture(toBrowserError(report), {
      tags: { origen: 'web', tipo: report.kind },
      extra: { ruta: report.path, userAgent: req.get('user-agent') ?? 'desconocido' },
      ...(userId && { userId }),
    });
    res.status(204).end();
  });

  return router;
}
