import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Logger } from '../../lib/logger.js';
import type { ImagesService } from './images.service.js';

export interface RegenerateOptions {
  /** Solo las fotos de pago que todavía no tienen miniatura limpia (subidas antes de la etapa 10). */
  onlyMissing: boolean;
  /** Fotos que se leen de la base por vez. */
  batchSize?: number;
}

export interface RegenerateResult {
  regenerated: number;
  skipped: number;
  failed: number;
}

/**
 * Regenera las versiones públicas de todas las fotos (o solo las que les falta la miniatura
 * limpia), de a una: Sharp usa mucha memoria y así no compite con la API.
 * Una foto que falla se registra y se sigue con las demás.
 */
export async function regenerateAll(
  deps: { prisma: PrismaClient; images: Pick<ImagesService, 'regenerateVersions'>; logger: Logger },
  { onlyMissing, batchSize = 50 }: RegenerateOptions,
): Promise<RegenerateResult> {
  const { prisma, images, logger } = deps;
  const result: RegenerateResult = { regenerated: 0, skipped: 0, failed: 0 };
  let cursor: string | undefined;

  for (;;) {
    const batch = await prisma.image.findMany({
      where: {
        status: { not: 'PROCESSING' },
        ...(onlyMissing && { isPaid: true, cleanThumbKey: null }),
      },
      orderBy: { id: 'asc' },
      take: batchSize,
      ...(cursor && { cursor: { id: cursor }, skip: 1 }),
      select: { id: true },
    });
    if (batch.length === 0) break;

    for (const { id } of batch) {
      try {
        if (await images.regenerateVersions(id)) result.regenerated++;
        else result.skipped++;
      } catch (error) {
        result.failed++;
        logger.error({ err: error, imageId: id }, 'No se pudo regenerar la foto');
      }
    }
    cursor = batch.at(-1)?.id;
    logger.info(result, 'Regenerando fotos…');
  }
  return result;
}
