import { randomUUID } from 'node:crypto';
import type {
  CreateImageFields,
  CreatorImage,
  ImageListQuery,
  ImagePage,
  PublicImage,
  SignedUrlResponse,
  UnlockedImagePage,
  UpdateImageInput,
} from '@app/shared';
import type { ImagesConfig } from '../../config/app-config.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { badRequest, conflict, forbidden, HttpError } from '../../lib/http-error.js';
import type { Logger } from '../../lib/logger.js';
import { isForeignKeyViolation, isRecordNotFound } from '../../lib/prisma.js';
import { CONTENT_TYPE_BY_EXTENSION, type ObjectStorage } from '../../lib/storage/object-storage.js';
import type { AuthUser } from '../auth/auth-context.js';
import { canGetOriginal, canSeeImage, resolveAccess } from './image-access.js';
import {
  PUBLIC_IMAGE_SELECT,
  type PublicImageRow,
  toCreatorImage,
  toPublicImage,
} from './image-mapper.js';
import { processUpload, renderPublicVersions } from './image-processing.js';

export interface ImagesServiceDeps {
  prisma: PrismaClient;
  storage: ObjectStorage;
  logger: Logger;
  config: ImagesConfig;
}

const notFound = () => new HttpError(404, 'NOT_FOUND', 'Imagen no encontrada');

const CREATOR_IMAGE_SELECT = {
  ...PUBLIC_IMAGE_SELECT,
  sizeBytes: true,
  _count: { select: { unlocks: true } },
} as const;

export function createImagesService({ prisma, storage, logger, config }: ImagesServiceDeps) {
  const ttl = config.previewUrlTtlSeconds;

  /** Ids de las imágenes (de la lista) que el usuario ya desbloqueó. */
  async function unlockedIds(viewer: AuthUser | undefined, imageIds: string[]) {
    if (!viewer || imageIds.length === 0) return new Set<string>();
    const unlocks = await prisma.unlock.findMany({
      where: { userId: viewer.id, imageId: { in: imageIds } },
      select: { imageId: true },
    });
    return new Set(unlocks.map((u) => u.imageId));
  }

  function assertPriceInRange(priceCoins: number): void {
    if (priceCoins < config.priceMinCoins || priceCoins > config.priceMaxCoins) {
      throw badRequest(
        'PRICE_OUT_OF_RANGE',
        `El precio tiene que estar entre ${config.priceMinCoins} y ${config.priceMaxCoins} coins`,
      );
    }
  }

  /** Borra objetos sin romper el flujo si falla (queda registrado para limpiar a mano). */
  async function deleteQuietly(keys: string[]): Promise<void> {
    try {
      await storage.delete(keys);
    } catch (error) {
      logger.error({ err: error, keys }, 'No se pudieron borrar objetos del almacenamiento');
    }
  }

  /** Sube varios objetos; si alguno falla, borra los que sí se subieron. */
  async function putAll(objects: { key: string; body: Buffer; contentType: string }[]) {
    const results = await Promise.allSettled(
      objects.map((o) => storage.put(o.key, o.body, o.contentType)),
    );
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) {
      await deleteQuietly(objects.map((o) => o.key));
      throw failed.reason;
    }
  }

  const publicKeys = (creatorId: string) => {
    const token = randomUUID();
    return {
      preview: `previews/${creatorId}/${token}.webp`,
      thumb: `thumbs/${creatorId}/${token}.webp`,
    };
  };

  async function findOwnImage(creatorId: string, imageId: string) {
    const image = await prisma.image.findFirst({
      where: { id: imageId, creatorId },
      select: { ...CREATOR_IMAGE_SELECT, originalKey: true },
    });
    if (!image) throw notFound();
    if (image.status === 'REMOVED') {
      throw forbidden('IMAGE_REMOVED', 'Esta imagen fue retirada por moderación');
    }
    return image;
  }

  return {
    // ---------------- Público ----------------

    /** Galería pública de un creador: solo imágenes publicadas, más nuevas primero. */
    async listByCreator(
      handle: string,
      { cursor, limit }: ImageListQuery,
      viewer: AuthUser | undefined,
    ): Promise<ImagePage> {
      const rows = await prisma.image.findMany({
        where: { status: 'PUBLISHED', creator: { handle, isActive: true } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        select: PUBLIC_IMAGE_SELECT,
      });
      const page = rows.slice(0, limit);
      const unlocked = await unlockedIds(
        viewer,
        page.map((r) => r.id),
      );
      const items = await Promise.all(
        page.map((row) =>
          toPublicImage(row, resolveAccess(row, viewer, unlocked.has(row.id)), storage, ttl),
        ),
      );
      return { items, nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null };
    },

    async getPublic(imageId: string, viewer: AuthUser | undefined): Promise<PublicImage> {
      const row: PublicImageRow | null = await prisma.image.findFirst({
        where: { id: imageId, creator: { isActive: true } },
        select: PUBLIC_IMAGE_SELECT,
      });
      if (!row) throw notFound();
      const access = resolveAccess(row, viewer, (await unlockedIds(viewer, [row.id])).has(row.id));
      if (!canSeeImage(row, access)) throw notFound();
      return toPublicImage(row, access, storage, ttl);
    },

    /**
     * URL firmada y corta del ORIGINAL. Es el único camino para obtenerlo.
     * 404 si la imagen no es visible para quien pregunta (no se revela que existe);
     * 403 si es visible pero está bloqueada.
     */
    async getOriginalUrl(
      imageId: string,
      viewer: AuthUser | undefined,
    ): Promise<SignedUrlResponse> {
      const image = await prisma.image.findFirst({
        where: { id: imageId, creator: { isActive: true } },
        select: { id: true, creatorId: true, isPaid: true, status: true, originalKey: true },
      });
      if (!image) throw notFound();

      const access = resolveAccess(
        image,
        viewer,
        (await unlockedIds(viewer, [image.id])).has(image.id),
      );
      if (!canSeeImage(image, access)) throw notFound();
      if (!canGetOriginal(image, access)) {
        throw forbidden('IMAGE_LOCKED', 'Desbloqueá la imagen para ver el original');
      }

      const ttlSeconds = config.originalUrlTtlSeconds;
      return {
        url: await storage.signedUrl(image.originalKey, ttlSeconds),
        expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      };
    },

    /**
     * "Mis fotos": lo que el usuario desbloqueó, lo último primero. Incluye las ocultas
     * (pagó, no pierde el acceso); excluye las retiradas por moderación y las de creadores inactivos.
     */
    async listUnlocked(
      viewer: AuthUser,
      { cursor, limit }: ImageListQuery,
    ): Promise<UnlockedImagePage> {
      const rows = await prisma.unlock.findMany({
        where: {
          userId: viewer.id,
          image: { status: { in: ['PUBLISHED', 'HIDDEN'] }, creator: { isActive: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        select: {
          id: true,
          createdAt: true,
          priceCoins: true,
          image: { select: PUBLIC_IMAGE_SELECT },
        },
      });
      const page = rows.slice(0, limit);
      const items = await Promise.all(
        page.map(async (row) => ({
          unlockId: row.id,
          unlockedAt: row.createdAt.toISOString(),
          paidCoins: row.priceCoins,
          image: await toPublicImage(
            row.image,
            resolveAccess(row.image, viewer, true),
            storage,
            ttl,
          ),
        })),
      );
      return { items, nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null };
    },

    // ---------------- Creador ----------------

    async listOwn(creatorId: string): Promise<CreatorImage[]> {
      const rows = await prisma.image.findMany({
        where: { creatorId, status: { not: 'PROCESSING' } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: CREATOR_IMAGE_SELECT,
      });
      return Promise.all(rows.map((row) => toCreatorImage(row, storage, ttl)));
    },

    /** Procesa, sube las 3 versiones y recién entonces crea el registro (ya publicado). */
    async create(
      creatorId: string,
      file: Buffer,
      fields: CreateImageFields,
    ): Promise<CreatorImage> {
      if (fields.priceCoins !== undefined) assertPriceInRange(fields.priceCoins);

      const processed = await processUpload(file, {
        isPaid: fields.isPaid,
        maxPixels: config.maxImagePixels,
        previewStyle: config.previewStyle,
      });

      const keys = {
        original: `originals/${creatorId}/${randomUUID()}.${processed.extension}`,
        ...publicKeys(creatorId),
      };
      await putAll([
        {
          key: keys.original,
          body: processed.original,
          contentType: CONTENT_TYPE_BY_EXTENSION[processed.extension],
        },
        { key: keys.preview, body: processed.preview, contentType: 'image/webp' },
        { key: keys.thumb, body: processed.thumb, contentType: 'image/webp' },
      ]);

      try {
        const row = await prisma.image.create({
          data: {
            creatorId,
            title: fields.title,
            description: fields.description ?? null,
            originalKey: keys.original,
            previewKey: keys.preview,
            thumbKey: keys.thumb,
            mimeType: processed.mimeType,
            width: processed.width,
            height: processed.height,
            sizeBytes: processed.original.length,
            isPaid: fields.isPaid,
            priceCoins: fields.priceCoins ?? null,
            status: 'PUBLISHED',
            publishedAt: new Date(),
          },
          select: CREATOR_IMAGE_SELECT,
        });
        return await toCreatorImage(row, storage, ttl);
      } catch (error) {
        await deleteQuietly(Object.values(keys));
        throw error;
      }
    },

    async update(
      creatorId: string,
      imageId: string,
      input: UpdateImageInput,
    ): Promise<CreatorImage> {
      const image = await findOwnImage(creatorId, imageId);

      const isPaid = input.isPaid ?? image.isPaid;
      const priceCoins = isPaid ? (input.priceCoins ?? image.priceCoins) : null;
      if (isPaid) {
        if (priceCoins === null) {
          throw badRequest('PRICE_REQUIRED', 'Una imagen de pago necesita un precio');
        }
        assertPriceInRange(priceCoins);
      }

      // Si cambia entre gratis y pago, las versiones públicas se regeneran:
      // una imagen que pasa a ser de pago NO puede quedar con vistas previas sin marca.
      let newKeys: ReturnType<typeof publicKeys> | null = null;
      if (isPaid !== image.isPaid) {
        const original = await storage.get(image.originalKey);
        const versions = await renderPublicVersions(original, {
          isPaid,
          maxPixels: config.maxImagePixels,
          previewStyle: config.previewStyle,
        });
        newKeys = publicKeys(creatorId);
        await putAll([
          { key: newKeys.preview, body: versions.preview, contentType: 'image/webp' },
          { key: newKeys.thumb, body: versions.thumb, contentType: 'image/webp' },
        ]);
      }

      try {
        const row = await prisma.image.update({
          // Si un admin la retiró entre la lectura y esta escritura, no se toca (P2025).
          where: { id: image.id, status: { not: 'REMOVED' } },
          data: {
            ...(input.title !== undefined && { title: input.title }),
            ...(input.description !== undefined && {
              description: input.description === '' ? null : input.description,
            }),
            ...(input.status !== undefined && { status: input.status }),
            ...(input.status === 'PUBLISHED' && { publishedAt: new Date() }),
            isPaid,
            priceCoins,
            ...(newKeys && { previewKey: newKeys.preview, thumbKey: newKeys.thumb }),
          },
          select: CREATOR_IMAGE_SELECT,
        });
        if (newKeys) {
          await deleteQuietly([image.previewKey, image.thumbKey].filter((k) => k !== null));
        }
        return await toCreatorImage(row, storage, ttl);
      } catch (error) {
        if (newKeys) await deleteQuietly(Object.values(newKeys));
        if (isRecordNotFound(error)) {
          throw forbidden('IMAGE_REMOVED', 'Esta imagen fue retirada por moderación');
        }
        throw error;
      }
    },

    /**
     * Borra una imagen. Si alguien ya la compró no se puede borrar (perdería lo que pagó):
     * en ese caso el creador puede ocultarla.
     */
    async remove(creatorId: string, imageId: string): Promise<void> {
      const image = await findOwnImage(creatorId, imageId);
      const hasBuyers = () =>
        conflict(
          'IMAGE_HAS_BUYERS',
          'Esta imagen ya fue desbloqueada por usuarios: podés ocultarla, pero no borrarla',
        );
      if (image._count.unlocks > 0) throw hasBuyers();
      try {
        await prisma.image.delete({ where: { id: image.id } });
      } catch (error) {
        // Alguien la desbloqueó justo ahora: la FK de la base impide borrarla.
        if (isForeignKeyViolation(error)) throw hasBuyers();
        throw error;
      }
      await deleteQuietly(
        [image.originalKey, image.previewKey, image.thumbKey].filter((k) => k !== null),
      );
    },
  };
}

export type ImagesService = ReturnType<typeof createImagesService>;
