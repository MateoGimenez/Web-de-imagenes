/**
 * Vuelve a generar miniaturas y vistas previas desde los originales guardados.
 *   pnpm --filter @app/api images:regenerate                  todas (después de cambiar PREVIEW_STYLE)
 *   pnpm --filter @app/api images:regenerate --solo-faltantes  solo las de pago sin miniatura limpia
 * En producción (imagen tools):
 *   docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrate \
 *     pnpm exec tsx src/scripts/regenerate-images.ts --solo-faltantes
 * Se puede cortar y volver a correr: cada foto se reemplaza entera o no se toca.
 */
import { buildAppConfig } from '../config/app-config.js';
import { loadEnv } from '../config/env.js';
import { createLogger } from '../lib/logger.js';
import { createPrismaClient } from '../lib/prisma.js';
import { createStorageFromEnv } from '../lib/storage/index.js';
import { createPreviewCdnFromEnv } from '../lib/storage/preview-cdn.js';
import { createImagesService } from '../modules/images/images.service.js';
import { createPreviewCdnService } from '../modules/images/preview-cdn.service.js';
import { regenerateAll } from '../modules/images/regenerate.js';

const onlyMissing = process.argv.includes('--solo-faltantes');
const env = loadEnv();
const logger = createLogger(env);
const prisma = createPrismaClient(env.DATABASE_URL);
try {
  const config = buildAppConfig(env);
  const storage = createStorageFromEnv(env);
  const images = createImagesService({
    prisma,
    storage,
    logger,
    config: config.images,
    previewCdn: createPreviewCdnService({
      prisma,
      storage,
      cdn: createPreviewCdnFromEnv(env),
      logger,
    }),
  });
  logger.info(
    { onlyMissing, previewStyle: config.images.previewStyle },
    'Regenerando versiones de las fotos',
  );
  const result = await regenerateAll({ prisma, images, logger }, { onlyMissing });
  logger.info(result, 'Listo');
  if (result.failed > 0) process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
