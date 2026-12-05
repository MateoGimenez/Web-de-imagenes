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
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { badRequest, conflict, forbidden, HttpError } from '../../lib/http-error.js';
import type { Logger } from '../../lib/logger.js';
import { isForeignKeyViolation, isRecordNotFound } from '../../lib/prisma.js';
import { CONTENT_TYPE_BY_EXTENSION, type ObjectStorage } from '../../lib/storage/object-storage.js';
import type { AuthUser } from '../auth/auth-context.js';
import { canGetOriginal, canSeeImage, resolveAccess } from './image-access.js';
import { PUBLIC_IMAGE_SELECT, toCreatorImage, toPublicImage } from './image-mapper.js';
import { processUpload, type PublicVersions, renderPublicVersions } from './image-processing.js';
import type { PreviewCdnService } from './preview-cdn.service.js';

export interface ImagesServiceDeps {
  prisma: PrismaClient;
  storage: ObjectStorage;
  logger: Logger;
  config: ImagesConfig;
  /** CDN opcional de vistas previas protegidas. */
  previewCdn: PreviewCdnService;
}

const notFound = () => new HttpError(404, 'NOT_FOUND', 'Imagen no encontrada');

const CREATOR_IMAGE_SELECT = {
  ...PUBLIC_IMAGE_SELECT,
  sizeBytes: true,
  _count: { select: { unlocks: true } },
} as const;

export function createImagesService({
  prisma,
  storage,
  logger,
  config,
  previewCdn,
}: ImagesServiceDeps) {
  const urls = {
    storage,
    ttlSeconds: config.previewUrlTtlSeconds,
    cdnBaseUrl: previewCdn.publicBaseUrl,
  };

  /** Ids de las imágenes (de la lista) que el usuario ya desbloqueó. */
  async function unlockedIds(viewer: AuthUser | undefined, imageIds: string[]) {
    if (!viewer || imageIds.length === 0) return new Set<string>();
    const unlocks = await prisma.unlock.findMany({
      where: { userId: viewer.id, imageId: { in: imageIds } },
      select: { imageId: true },
    });
    return new Set(unlocks.map((u) => u.imageId));
  }

  /**
   * Una foto de pago necesita precio: el propio o el de su evento. Si no tiene ninguno no se
   * podría comprar, así que no se acepta.
   */
  async function assertHasPrice(ownPrice: number | null, albumId: string | null): Promise<void> {
    if (ownPrice !== null) return;
    const album = albumId
      ? await prisma.album.findUnique({ where: { id: albumId }, select: { priceCents: true } })
      : null;
    if ((album?.priceCents ?? null) === null) {
      throw badRequest(
        'PRICE_REQUIRED',
        albumId
          ? 'El evento no tiene precio: ponéle uno al evento o a esta foto'
          : 'Una foto de pago sin evento necesita su propio precio',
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

  /** Claves nuevas para las versiones generadas (nombres al azar: nunca se reescribe un objeto). */
  const versionKeys = (creatorId: string, versions: PublicVersions) => {
    const token = randomUUID();
    return {
      preview: `previews/${creatorId}/${token}.webp`,
      thumb: `thumbs/${creatorId}/${token}.webp`,
      cleanThumb: versions.cleanThumb ? `cleanthumbs/${creatorId}/${token}.webp` : null,
    };
  };
  type VersionKeys = ReturnType<typeof versionKeys>;

  const keyList = (keys: Record<string, string | null>) =>
    Object.values(keys).filter((key): key is string => key !== null);

  /** Objetos a subir para las versiones generadas. */
  function versionObjects(keys: VersionKeys, versions: PublicVersions) {
    const webp = (key: string, body: Buffer) => ({ key, body, contentType: 'image/webp' });
    return [
      webp(keys.preview, versions.preview),
      webp(keys.thumb, versions.thumb),
      ...(keys.cleanThumb && versions.cleanThumb
        ? [webp(keys.cleanThumb, versions.cleanThumb)]
        : []),
    ];
  }

  /** Genera y sube las versiones públicas desde el original guardado. */
  async function renderAndStore(creatorId: string, originalKey: string, isPaid: boolean) {
    const original = await storage.get(originalKey);
    const versions = await renderPublicVersions(original, {
      isPaid,
      maxPixels: config.maxImagePixels,
      previewStyle: config.previewStyle,
    });
    const keys = versionKeys(creatorId, versions);
    await putAll(versionObjects(keys, versions));
    return keys;
  }

  /** Columnas de versiones nuevas: todavía no están en el CDN (se copian al sincronizar). */
  const versionColumns = (keys: VersionKeys) => ({
    previewKey: keys.preview,
    thumbKey: keys.thumb,
    cleanThumbKey: keys.cleanThumb,
    cdnPreviews: false,
  });

  /** Borra versiones reemplazadas: la copia privada y, si había, la del CDN. */
  async function discardVersions(image: {
    previewKey: string | null;
    thumbKey: string | null;
    cleanThumbKey: string | null;
  }) {
    await deleteQuietly(
      keyList({ p: image.previewKey, t: image.thumbKey, c: image.cleanThumbKey }),
    );
    await previewCdn.discard(keyList({ p: image.previewKey, t: image.thumbKey }));
  }

  /** El álbum tiene que ser del mismo fotógrafo que la foto. */
  async function assertOwnAlbum(creatorId: string, albumId: string): Promise<void> {
    const album = await prisma.album.findFirst({
      where: { id: albumId, creatorId },
      select: { id: true },
    });
    if (!album) throw badRequest('ALBUM_NOT_FOUND', 'Ese álbum no existe');
  }

  async function findOwnImage(creatorId: string, imageId: string) {
    const image = await prisma.image.findFirst({
      where: { id: imageId, creatorId },
      select: { ...CREATOR_IMAGE_SELECT, originalKey: true, cleanThumbKey: true },
    });
    if (!image) throw notFound();
    if (image.status === 'REMOVED') {
      throw forbidden('IMAGE_REMOVED', 'Esta imagen fue retirada por moderación');
    }
    return image;
  }

  /** Página de fotos publicadas que cumplen `where`, con el acceso de quien mira. */
  async function listPublished(
    where: Prisma.ImageWhereInput,
    { cursor, limit }: ImageListQuery,
    viewer: AuthUser | undefined,
  ): Promise<ImagePage> {
    const rows = await prisma.image.findMany({
      where: { ...where, status: 'PUBLISHED' },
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
      page.map((row) => toPublicImage(row, resolveAccess(row, viewer, unlocked.has(row.id)), urls)),
    );
    return { items, nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null };
  }

  return {
    // ---------------- Público ----------------

    /** Galería pública de un creador: solo imágenes publicadas, más nuevas primero. */
    async listByCreator(
      handle: string,
      query: ImageListQuery,
      viewer: AuthUser | undefined,
    ): Promise<ImagePage> {
      return listPublished({ creator: { handle, isActive: true } }, query, viewer);
    },

    /** Fotos publicadas de un álbum visible, más nuevas primero. */
    async listByAlbum(
      albumId: string,
      query: ImageListQuery,
      viewer: AuthUser | undefined,
    ): Promise<ImagePage> {
      return listPublished({ albumId, creator: { isActive: true } }, query, viewer);
    },

    /** Origen de las URLs de vistas previas (lo usan las portadas de los álbumes). */
    urls,

    async getPublic(imageId: string, viewer: AuthUser | undefined): Promise<PublicImage> {
      const row = await prisma.image.findFirst({
        where: { id: imageId },
        select: {
          ...PUBLIC_IMAGE_SELECT,
          creator: { select: { ...PUBLIC_IMAGE_SELECT.creator.select, isActive: true } },
        },
      });
      if (!row) throw notFound();
      const unlocked = (await unlockedIds(viewer, [row.id])).has(row.id);
      // Con el fotógrafo suspendido, su foto solo la ve quien ya la compró.
      if (!row.creator.isActive && !unlocked) throw notFound();
      const access = resolveAccess(row, viewer, unlocked);
      if (!canSeeImage(row, access)) throw notFound();
      return toPublicImage(row, access, urls);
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
        where: { id: imageId },
        select: {
          id: true,
          creatorId: true,
          isPaid: true,
          status: true,
          originalKey: true,
          creator: { select: { isActive: true } },
        },
      });
      if (!image) throw notFound();

      const unlocked = (await unlockedIds(viewer, [image.id])).has(image.id);
      // Suspender a un fotógrafo no le quita a nadie lo que ya pagó: el original sigue saliendo
      // para quien lo compró (y para nadie más).
      if (!image.creator.isActive && !unlocked) throw notFound();
      const access = resolveAccess(image, viewer, unlocked);
      if (!canSeeImage(image, access)) throw notFound();
      if (!canGetOriginal(image, access)) {
        throw forbidden('IMAGE_LOCKED', 'Comprá la foto para ver el original');
      }

      const ttlSeconds = config.originalUrlTtlSeconds;
      return {
        url: await storage.signedUrl(image.originalKey, ttlSeconds),
        expiresAt: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      };
    },

    /**
     * "Mis fotos": lo que el usuario compró, lo último primero. Incluye las ocultas
     * (pagó, no pierde el acceso) y las de fotógrafos suspendidos (tampoco); excluye solo las
     * retiradas por moderación.
     */
    async listUnlocked(
      viewer: AuthUser,
      { cursor, limit }: ImageListQuery,
    ): Promise<UnlockedImagePage> {
      const rows = await prisma.unlock.findMany({
        where: {
          userId: viewer.id,
          image: { status: { in: ['PUBLISHED', 'HIDDEN'] } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        select: {
          id: true,
          createdAt: true,
          priceCents: true,
          currency: true,
          orderId: true,
          image: {
            select: {
              ...PUBLIC_IMAGE_SELECT,
              album: {
                select: {
                  priceCents: true,
                  slug: true,
                  title: true,
                  eventDate: true,
                  isVisible: true,
                  creator: { select: { isActive: true } },
                },
              },
            },
          },
        },
      });
      const page = rows.slice(0, limit);
      const items = await Promise.all(
        page.map(async (row) => ({
          unlockId: row.id,
          unlockedAt: row.createdAt.toISOString(),
          paidCents: row.priceCents,
          currency: row.currency,
          orderId: row.orderId,
          album: row.image.album
            ? {
                slug: row.image.album.slug,
                title: row.image.album.title,
                eventDate: row.image.album.eventDate?.toISOString().slice(0, 10) ?? null,
                isPublic: row.image.album.isVisible && row.image.album.creator.isActive,
              }
            : null,
          image: await toPublicImage(row.image, resolveAccess(row.image, viewer, true), urls),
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
      return Promise.all(rows.map((row) => toCreatorImage(row, urls)));
    },

    /** Procesa, sube las 3 versiones y recién entonces crea el registro (ya publicado). */
    async create(
      creatorId: string,
      file: Buffer,
      fields: CreateImageFields,
    ): Promise<CreatorImage> {
      if (fields.albumId) await assertOwnAlbum(creatorId, fields.albumId);
      if (fields.isPaid) await assertHasPrice(fields.priceCents ?? null, fields.albumId ?? null);

      const processed = await processUpload(file, {
        isPaid: fields.isPaid,
        maxPixels: config.maxImagePixels,
        previewStyle: config.previewStyle,
      });

      const originalKey = `originals/${creatorId}/${randomUUID()}.${processed.extension}`;
      const keys = versionKeys(creatorId, processed);
      await putAll([
        {
          key: originalKey,
          body: processed.original,
          contentType: CONTENT_TYPE_BY_EXTENSION[processed.extension],
        },
        ...versionObjects(keys, processed),
      ]);

      try {
        const row = await prisma.image.create({
          data: {
            creatorId,
            title: fields.title,
            description: fields.description ?? null,
            albumId: fields.albumId ?? null,
            originalKey,
            ...versionColumns(keys),
            mimeType: processed.mimeType,
            width: processed.width,
            height: processed.height,
            sizeBytes: processed.original.length,
            isPaid: fields.isPaid,
            priceCents: fields.isPaid ? (fields.priceCents ?? null) : null,
            status: 'PUBLISHED',
            publishedAt: new Date(),
          },
          select: CREATOR_IMAGE_SELECT,
        });
        await previewCdn.syncQuietly(row.id);
        return await toCreatorImage(row, urls);
      } catch (error) {
        await deleteQuietly([originalKey, ...keyList(keys)]);
        throw error;
      }
    },

    async update(
      creatorId: string,
      imageId: string,
      input: UpdateImageInput,
    ): Promise<CreatorImage> {
      const image = await findOwnImage(creatorId, imageId);
      if (input.albumId) await assertOwnAlbum(creatorId, input.albumId);

      const isPaid = input.isPaid ?? image.isPaid;
      // Precio propio: el que vino (null = volver al del evento) o el que ya tenía.
      const priceCents = isPaid
        ? input.priceCents !== undefined
          ? input.priceCents
          : image.priceCents
        : null;
      if (isPaid) {
        await assertHasPrice(
          priceCents,
          input.albumId !== undefined ? input.albumId : image.albumId,
        );
      }

      // Si cambia entre gratis y pago, las versiones públicas se regeneran:
      // una imagen que pasa a ser de pago NO puede quedar con vistas previas sin marca.
      const newKeys =
        isPaid !== image.isPaid ? await renderAndStore(creatorId, image.originalKey, isPaid) : null;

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
            ...(input.albumId !== undefined && { albumId: input.albumId }),
            isPaid,
            priceCents,
            ...(newKeys && versionColumns(newKeys)),
          },
          select: CREATOR_IMAGE_SELECT,
        });
        if (newKeys) await discardVersions(image);
        // Publicar, ocultar o pasar a pago/gratis cambia lo que puede estar en el CDN.
        await previewCdn.syncQuietly(image.id);
        return await toCreatorImage(row, urls);
      } catch (error) {
        if (newKeys) await deleteQuietly(keyList(newKeys));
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
          'Esta foto ya la compraron: podés ocultarla, pero no borrarla',
        );
      if (image._count.unlocks > 0) throw hasBuyers();
      try {
        await prisma.image.delete({ where: { id: image.id } });
      } catch (error) {
        // Alguien la compró justo ahora: la FK de la base impide borrarla.
        if (isForeignKeyViolation(error)) throw hasBuyers();
        throw error;
      }
      await deleteQuietly([image.originalKey]);
      await discardVersions(image);
    },

    /**
     * Vuelve a generar las versiones de una imagen desde su original, con el estilo de vista
     * previa actual (PREVIEW_STYLE). Lo usa el script `images:regenerate`.
     * Si la imagen cambió mientras tanto (el creador la pasó a gratis, se borró), no toca nada
     * y devuelve false.
     */
    async regenerateVersions(imageId: string): Promise<boolean> {
      const image = await prisma.image.findUnique({
        where: { id: imageId },
        select: {
          id: true,
          creatorId: true,
          isPaid: true,
          originalKey: true,
          previewKey: true,
          thumbKey: true,
          cleanThumbKey: true,
        },
      });
      if (!image) return false;

      const keys = await renderAndStore(image.creatorId, image.originalKey, image.isPaid);
      // Solo si nada cambió desde la lectura (mismas claves y mismo gratis/pago).
      const { count } = await prisma.image.updateMany({
        where: { id: image.id, isPaid: image.isPaid, previewKey: image.previewKey },
        data: versionColumns(keys),
      });
      if (count === 0) {
        await deleteQuietly(keyList(keys));
        return false;
      }
      await discardVersions(image);
      await previewCdn.syncQuietly(image.id);
      return true;
    },
  };
}

export type ImagesService = ReturnType<typeof createImagesService>;
