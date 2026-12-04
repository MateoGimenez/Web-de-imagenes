import type { PrismaClient } from '../../generated/prisma/client.js';
import type { ErrorReporter } from '../../lib/error-reporter.js';
import type { Logger } from '../../lib/logger.js';
import type { CdnReconcileResult, PreviewCdnService } from '../images/preview-cdn.service.js';

export interface MaintenanceConfig {
  /** Cada cuánto corre la limpieza dentro de la API. 0 = no corre (se usa un cron externo). */
  intervalMinutes: number;
  /** Un pedido PENDING más viejo que esto se da por abandonado (pasa a FAILED). */
  pendingOrderTtlMs: number;
}

export interface MaintenanceResult {
  expiredSessions: number;
  expiredTokens: number;
  expiredRateLimits: number;
  abandonedOrders: number;
  /** Fotos corregidas en el CDN de vistas previas (null si no hay CDN). */
  cdn: CdnReconcileResult | null;
}

/**
 * Limpieza periódica. Todas las tareas son idempotentes: si dos instancias de la API la
 * corren a la vez, no pasa nada (cada fila se borra o se actualiza una sola vez).
 */
export function createMaintenanceService({
  prisma,
  logger,
  config,
  reporter,
  previewCdn,
}: {
  prisma: PrismaClient;
  logger: Logger;
  config: MaintenanceConfig;
  reporter?: ErrorReporter;
  /** Con CDN: reintenta lo que falló, copia lo nuevo al activarlo y lo vacía al apagarlo. */
  previewCdn?: Pick<PreviewCdnService, 'reconcile'>;
}) {
  /** Por dónde sigue el CDN en la próxima pasada (de a tandas, dando la vuelta). */
  let cdnCursor: string | undefined;

  async function reconcileCdn(): Promise<CdnReconcileResult | null> {
    if (!previewCdn) return null;
    const result = await previewCdn.reconcile({ ...(cdnCursor && { afterId: cdnCursor }) });
    cdnCursor = result.lastId ?? undefined;
    return result;
  }

  async function runOnce(now = new Date()): Promise<MaintenanceResult> {
    const sessions = await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
    const tokens = await prisma.authToken.deleteMany({ where: { expiresAt: { lt: now } } });
    const rateLimits = await prisma.rateLimitHit.deleteMany({ where: { resetAt: { lt: now } } });
    // Solo cambia el estado. Si después llega el aviso de pago aprobado, el pedido se paga
    // igual: el webhook acepta pedidos FAILED.
    const orders = await prisma.order.updateMany({
      where: {
        status: 'PENDING',
        createdAt: { lt: new Date(now.getTime() - config.pendingOrderTtlMs) },
      },
      data: { status: 'FAILED' },
    });

    const result: MaintenanceResult = {
      expiredSessions: sessions.count,
      expiredTokens: tokens.count,
      expiredRateLimits: rateLimits.count,
      abandonedOrders: orders.count,
      cdn: await reconcileCdn(),
    };
    logger.info({ maintenance: result }, 'Limpieza periódica terminada');
    return result;
  }

  /** Programa la limpieza dentro del proceso. Devuelve una función para detenerla. */
  function schedule(): () => void {
    if (config.intervalMinutes === 0) return () => undefined;
    const run = () => {
      runOnce().catch((error: unknown) => {
        logger.error({ err: error }, 'Falló la limpieza periódica');
        reporter?.capture(error, { tags: { origen: 'limpieza' } });
      });
    };
    const timer = setInterval(run, config.intervalMinutes * 60_000);
    timer.unref();
    setTimeout(run, 30_000).unref(); // primera pasada poco después de arrancar
    return () => {
      clearInterval(timer);
    };
  }

  return { runOnce, schedule };
}

export type MaintenanceService = ReturnType<typeof createMaintenanceService>;
