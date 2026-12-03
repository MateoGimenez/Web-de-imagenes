import type { ErrorEvent } from '@sentry/node';
import type { Logger } from './logger.js';

/** Datos extra de un error. Nunca poner emails, tokens, cookies ni datos de pago. */
export interface ErrorContext {
  /** Valores cortos para filtrar en el panel (p. ej. `origen: 'web'`). */
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  /** Solo el id: Sentry no recibe el email ni el nombre. */
  userId?: string;
}

/**
 * Envía los errores inesperados a un servicio de seguimiento (Sentry o GlitchTip).
 * Sin DSN no hace nada: los errores igual quedan en los logs.
 */
export interface ErrorReporter {
  capture(error: unknown, context?: ErrorContext): void;
  /** Espera a que salgan los errores pendientes (antes de cerrar el proceso). */
  flush(timeoutMs?: number): Promise<void>;
}

export const noopErrorReporter: ErrorReporter = {
  capture: () => undefined,
  flush: () => Promise.resolve(),
};

export interface ErrorReporterOptions {
  dsn?: string | undefined;
  environment: string;
  release?: string | undefined;
}

/** Quita la query de una URL: ahí pueden viajar tokens o firmas. */
export function stripQuery(url: string): string {
  return url.split(/[?#]/, 1)[0] ?? '';
}

/**
 * Última barrera antes de mandar un error afuera: borra todo lo que pueda tener datos
 * personales o secretos (cookies, cabeceras, cuerpo, query) y deja del usuario solo su id.
 */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    const { method, url } = event.request;
    event.request = {
      ...(method !== undefined && { method }),
      ...(url !== undefined && { url: stripQuery(url) }),
    };
  }
  if (event.user) {
    event.user = event.user.id === undefined ? {} : { id: event.user.id };
  }
  delete event.breadcrumbs;
  return event;
}

/** Arma el reporter. Sentry se carga solo si hay DSN (sin DSN no se toca la red). */
export async function createErrorReporter(
  options: ErrorReporterOptions,
  logger: Logger,
): Promise<ErrorReporter> {
  if (!options.dsn) return noopErrorReporter;

  const Sentry = await import('@sentry/node');
  // Sin las integraciones automáticas: solo reportamos errores (nada de trazas ni
  // instrumentación de HTTP o de la base), y los capturamos nosotros a mano.
  Sentry.initWithoutDefaultIntegrations({
    dsn: options.dsn,
    environment: options.environment,
    ...(options.release !== undefined && { release: options.release }),
    // Nada de datos personales: ni usuario automático, cookies, cabeceras, cuerpos ni query.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    integrations: [
      Sentry.linkedErrorsIntegration(),
      Sentry.dedupeIntegration(),
      Sentry.functionToStringIntegration(),
      Sentry.nodeContextIntegration(),
      Sentry.contextLinesIntegration(),
    ],
    beforeSend: scrubEvent,
  });
  logger.info({ environment: options.environment }, 'Seguimiento de errores activado (Sentry)');

  return {
    capture(error, context = {}) {
      Sentry.withScope((scope) => {
        if (context.tags) scope.setTags(context.tags);
        if (context.extra) scope.setExtras(context.extra);
        if (context.userId) scope.setUser({ id: context.userId });
        Sentry.captureException(error);
      });
    },
    async flush(timeoutMs = 2000) {
      await Sentry.flush(timeoutMs);
    },
  };
}
