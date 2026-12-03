import type { ClientErrorReport } from '@app/shared';
import { ApiError, apiRequest } from './api-client';

type Kind = ClientErrorReport['kind'];

/** Como mucho estos reportes por carga de página: un error en un bucle no inunda la API. */
const MAX_REPORTS_PER_PAGE = 5;

/** Ruido que no es de nuestro código (extensiones del navegador, avisos benignos). */
const IGNORED = [/extension:\/\//, /ResizeObserver loop/, /^Script error\.?$/];

function describe(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) {
    return { message: error.message || error.name, ...(error.stack && { stack: error.stack }) };
  }
  return { message: typeof error === 'string' ? error : 'Error desconocido' };
}

/**
 * Arma el reporte de un error, o `undefined` si no hay que mandarlo.
 * No se reportan los errores de la API con código < 500: son respuestas esperadas
 * (sesión vencida, validación) que la pantalla ya le muestra a la persona.
 */
export function buildReport(
  error: unknown,
  kind: Kind,
  path: string,
): ClientErrorReport | undefined {
  if (error instanceof ApiError && error.status < 500) return undefined;
  const { message, stack } = describe(error);
  const texts = [message, stack ?? ''];
  if (IGNORED.some((pattern) => texts.some((text) => pattern.test(text)))) return undefined;
  return {
    kind,
    message: message.slice(0, 500),
    ...(stack && { stack: stack.slice(0, 4000) }),
    // Solo la ruta: la query puede traer tokens (restablecer clave, verificar email).
    path: path.slice(0, 300) || '/',
  };
}

/** Crea el reportero. `send` se inyecta para poder testearlo sin red. */
export function createClientErrorReporter(send: (report: ClientErrorReport) => Promise<unknown>) {
  const seen = new Set<string>();

  return function report(error: unknown, kind: Kind, path = window.location.pathname): void {
    const built = buildReport(error, kind, path);
    if (!built) return;
    const key = `${built.kind}:${built.message}`;
    if (seen.has(key) || seen.size >= MAX_REPORTS_PER_PAGE) return;
    seen.add(key);
    // Si el reporte falla, no hay nada más que hacer: nunca debe romper la página.
    send(built).catch(() => undefined);
  };
}

export const reportClientError = createClientErrorReporter((report) =>
  apiRequest('/client-errors', { method: 'POST', body: report }),
);

/** Escucha los errores que nadie atrapó. Solo en producción (en desarrollo ya se ven). */
export function installGlobalErrorReporting(): void {
  if (!import.meta.env.PROD) return;
  window.addEventListener('error', (event) => {
    reportClientError(event.error ?? event.message, 'error');
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason, 'unhandledrejection');
  });
}
