/**
 * Pone al día el CDN de vistas previas de una sola vez (el mantenimiento lo hace de a poco):
 * copia las vistas previas protegidas que falten y borra las que no deberían estar.
 *   pnpm --filter @app/api images:cdn-sync
 * Úsalo después de activar el CDN, o para vaciarlo antes de apagarlo (dejá CDN_PREVIEWS_BUCKET
 * y sacá CDN_PREVIEWS_PUBLIC_URL). En producción (imagen tools):
 *   docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrate \
 *     pnpm exec tsx src/scripts/sync-cdn.ts
 */
import { loadEnv } from '../config/env.js';
import { createLogger } from '../lib/logger.js';
import { createPrismaClient } from '../lib/prisma.js';
import { createStorageFromEnv } from '../lib/storage/index.js';
import { createPreviewCdnFromEnv } from '../lib/storage/preview-cdn.js';
import { createPreviewCdnService } from '../modules/images/preview-cdn.service.js';

const env = loadEnv();
const logger = createLogger(env);
const prisma = createPrismaClient(env.DATABASE_URL);
try {
  const cdn = createPreviewCdnFromEnv(env);
  if (!cdn) throw new Error('No hay CDN configurado (CDN_PREVIEWS_BUCKET)');
  const service = createPreviewCdnService({
    prisma,
    storage: createStorageFromEnv(env),
    cdn,
    logger,
  });
  const total = { published: 0, unpublished: 0, failed: 0 };
  // Una pasada completa, de a tandas de 200 fotos.
  let afterId: string | undefined;
  do {
    const batch = await service.reconcile({ limit: 200, ...(afterId && { afterId }) });
    total.published += batch.published;
    total.unpublished += batch.unpublished;
    total.failed += batch.failed;
    logger.info({ batch }, 'Tanda sincronizada');
    afterId = batch.lastId ?? undefined;
  } while (afterId);
  logger.info({ ...total, publicando: cdn.publicBaseUrl !== null }, 'CDN al día');
  if (total.failed > 0) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
