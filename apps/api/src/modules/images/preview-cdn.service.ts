import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import type { Logger } from '../../lib/logger.js';
import type { PreviewCdn } from '../../lib/storage/preview-cdn.js';
import {
  CONTENT_TYPE_BY_EXTENSION,
  type ObjectStorage,
  type StoredExtension,
} from '../../lib/storage/object-storage.js';

/**
 * CDN opcional para las vistas previas PROTEGIDAS.
 *
 * La copia privada de cada versión sigue existiendo siempre; el CDN solo guarda una copia
 * extra de la miniatura y la vista previa con marca de agua (o desenfoque) de las fotos de
 * pago que se pueden ver en público. La columna `cdn_previews` dice qué fotos están copiadas.
 *
 * - Después de cada cambio (subir, editar, ocultar, retirar, suspender) se sincroniza la foto.
 * - Si eso falla, el mantenimiento periódico lo corrige (`reconcile`).
 * - Sin CDN configurado no hace nada: todo sigue con URLs firmadas.
 */

export type CdnSyncResult = 'published' | 'unpublished' | 'unchanged';

export interface CdnReconcileResult {
  published: number;
  unpublished: number;
  failed: number;
  /** Última foto revisada, para seguir desde ahí; null = se llegó al final. */
  lastId: string | null;
}

export interface CdnImageState {
  isPaid: boolean;
  status: string;
  creatorActive: boolean;
  thumbKey: string | null;
  previewKey: string | null;
}

/**
 * ¿Esta foto debería estar en el CDN? Solo si se está publicando (hay URL pública), es de
 * pago (sus versiones públicas están protegidas), está publicada y su creador está activo.
 */
export function shouldBeOnCdn(image: CdnImageState, publishing: boolean): boolean {
  return (
    publishing &&
    image.isPaid &&
    image.status === 'PUBLISHED' &&
    image.creatorActive &&
    image.thumbKey !== null &&
    image.previewKey !== null
  );
}

/** Fotos que deberían estar en el CDN (misma regla que `shouldBeOnCdn`, para la base). */
const WANTED_ON_CDN = {
  isPaid: true,
  status: 'PUBLISHED',
  creator: { isActive: true },
  thumbKey: { not: null },
  previewKey: { not: null },
} satisfies Prisma.ImageWhereInput;

interface LockedImage extends CdnImageState {
  cdnPreviews: boolean;
}

const contentTypeOf = (key: string) =>
  CONTENT_TYPE_BY_EXTENSION[key.split('.').pop() as StoredExtension];

const presentKeys = (image: CdnImageState) =>
  [image.thumbKey, image.previewKey].filter((key): key is string => key !== null);

export function createPreviewCdnService({
  prisma,
  storage,
  cdn,
  logger,
}: {
  prisma: PrismaClient;
  storage: ObjectStorage;
  cdn?: PreviewCdn | undefined;
  logger: Logger;
}) {
  const publishing = Boolean(cdn?.publicBaseUrl);

  /** Sube las copias; si una falla, intenta borrar las que sí subió (no deja restos). */
  async function upload(bucket: PreviewCdn['bucket'], keys: string[]): Promise<void> {
    try {
      for (const key of keys) await bucket.put(key, await storage.get(key), contentTypeOf(key));
    } catch (error) {
      await bucket.delete(keys).catch(() => undefined);
      throw error;
    }
  }

  /**
   * Deja una foto en el estado correcto. Bloquea su fila mientras tanto: dos sincronizaciones
   * de la misma foto (o una edición del creador) no se pisan.
   */
  async function syncImage(imageId: string): Promise<CdnSyncResult> {
    if (!cdn) return 'unchanged'; // sin bucket no hay nada que subir ni borrar
    return prisma.$transaction(
      async (tx) => {
        const [image] = await tx.$queryRaw<LockedImage[]>`
          SELECT i.is_paid AS "isPaid", i.status::text AS status, i.thumb_key AS "thumbKey",
                 i.preview_key AS "previewKey", i.cdn_previews AS "cdnPreviews",
                 c.is_active AS "creatorActive"
          FROM images i JOIN creator_profiles c ON c.id = i.creator_id
          WHERE i.id = ${imageId}::uuid
          FOR UPDATE OF i`;
        if (!image) return 'unchanged';

        const wanted = shouldBeOnCdn(image, publishing);
        if (wanted && !image.cdnPreviews) {
          await upload(cdn.bucket, presentKeys(image));
          await tx.image.update({ where: { id: imageId }, data: { cdnPreviews: true } });
          return 'published';
        }
        if (!wanted && image.cdnPreviews) {
          // Primero se borra: si falla, la marca queda y el mantenimiento reintenta.
          await cdn.bucket.delete(presentKeys(image));
          await tx.image.update({ where: { id: imageId }, data: { cdnPreviews: false } });
          return 'unpublished';
        }
        return 'unchanged';
      },
      { timeout: 30_000 },
    );
  }

  /** Igual que `syncImage`, pero un error no corta el pedido del usuario (queda registrado). */
  async function syncQuietly(imageId: string): Promise<void> {
    try {
      await syncImage(imageId);
    } catch (error) {
      logger.error({ err: error, imageId }, 'No se pudo sincronizar la foto con el CDN');
    }
  }

  return {
    /** Dirección pública del CDN, o null si las vistas previas van firmadas. */
    publicBaseUrl: publishing ? (cdn?.publicBaseUrl ?? null) : null,

    syncImage,
    syncQuietly,

    /** Sincroniza todas las fotos de un creador (al suspenderlo o reactivarlo). */
    async syncCreator(creatorId: string): Promise<void> {
      if (!cdn) return;
      const images = await prisma.image.findMany({
        where: { creatorId, OR: [{ cdnPreviews: true }, WANTED_ON_CDN] },
        select: { id: true },
      });
      for (const image of images) await syncQuietly(image.id);
    },

    /** Borra copias viejas del CDN (versiones reemplazadas o fotos borradas). No falla. */
    async discard(keys: readonly string[]): Promise<void> {
      if (!cdn || keys.length === 0) return;
      try {
        await cdn.bucket.delete(keys);
      } catch (error) {
        logger.error({ err: error, keys }, 'No se pudieron borrar copias del CDN');
      }
    },

    /**
     * Corrige hasta `limit` fotos que no están como deberían (lo usa el mantenimiento).
     * Sirve para reintentar fallas, para copiar todo al activar el CDN y para vaciarlo al
     * apagarlo (bucket configurado sin URL pública). Avanza por id con `afterId`: así las
     * fotos que fallan siempre no tapan a las demás. `creatorId` limita a un creador.
     */
    async reconcile({
      limit = 200,
      creatorId,
      afterId,
    }: { limit?: number; creatorId?: string; afterId?: string } = {}): Promise<CdnReconcileResult> {
      const result: CdnReconcileResult = { published: 0, unpublished: 0, failed: 0, lastId: null };
      if (!cdn) return result;
      const where: Prisma.ImageWhereInput = publishing
        ? {
            OR: [
              { cdnPreviews: true, NOT: WANTED_ON_CDN },
              { cdnPreviews: false, ...WANTED_ON_CDN },
            ],
          }
        : { cdnPreviews: true };
      const images = await prisma.image.findMany({
        where: {
          ...where,
          ...(creatorId && { creatorId }),
          ...(afterId && { id: { gt: afterId } }),
        },
        orderBy: { id: 'asc' },
        take: limit,
        select: { id: true },
      });
      for (const { id } of images) {
        try {
          const outcome = await syncImage(id);
          if (outcome !== 'unchanged') result[outcome] += 1;
        } catch (error) {
          result.failed += 1;
          logger.error({ err: error, imageId: id }, 'No se pudo sincronizar la foto con el CDN');
        }
      }
      result.lastId = images.length === limit ? (images.at(-1)?.id ?? null) : null;
      return result;
    },
  };
}

export type PreviewCdnService = ReturnType<typeof createPreviewCdnService>;
