import { clientErrorReportSchema, type ClientErrorReport } from '@app/shared';
import { Router } from 'express';
import type { ErrorReporter } from '../lib/error-reporter.js';
import type { Logger } from '../lib/logger.js';
import type { StackTranslator } from '../lib/source-maps.js';
import type { RateLimiters } from '../middlewares/rate-limit.js';

export interface ClientErrorsDeps {
  logger: Logger;
  reporter: ErrorReporter;
  limits: RateLimiters;
  stacks: StackTranslator;
}

/** Rearma el error del navegador para que Sentry lo agrupe y muestre su stack. */
export function toBrowserError(report: ClientErrorReport, stack = report.stack): Error {
  const error = new Error(report.message);
  error.name = 'ErrorDelNavegador';
  if (stack) error.stack = stack;
  return error;
}

/** La primera línea del stack que dice dónde pasó (para el log). */
function firstFrame(stack: string | undefined): string | undefined {
  return stack
    ?.split('\n')
    .find((line) => /:\d+:\d+\)?\s*$/.test(line))
    ?.trim();
}

/**
 * POST /api/client-errors: la web avisa de errores que pasaron en el navegador.
 * Pasa por CSRF (como todo POST) y tiene rate limit por IP. Responde 204 sin cuerpo.
 */
export function clientErrorsRouter({ logger, reporter, limits, stacks }: ClientErrorsDeps): Router {
  const router = Router();

  router.post('/', limits.byIp('clientErrorsPerIp'), async (req, res) => {
    const report = clientErrorReportSchema.parse(req.body);
    const userId = req.auth?.user.id;
    const stack = report.stack && (await stacks.translate(report.stack));

    logger.warn(
      {
        clientError: {
          kind: report.kind,
          message: report.message,
          path: report.path,
          where: firstFrame(stack),
        },
        userId,
      },
      'Error en el navegador',
    );
    reporter.capture(toBrowserError(report, stack), {
      tags: { origen: 'web', tipo: report.kind },
      extra: { ruta: report.path, userAgent: req.get('user-agent') ?? 'desconocido' },
      ...(userId && { userId }),
    });
    res.status(204).end();
  });

  return router;
}
