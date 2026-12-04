import {
  type CreateAlbumInput,
  type CreatorAlbum,
  type PublicAlbum,
  slugify,
  type UpdateAlbumInput,
} from '@app/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { badRequest, conflict, HttpError } from '../../lib/http-error.js';
import { isUniqueViolation } from '../../lib/prisma.js';
import { type PreviewUrlSource, publicThumbUrl } from '../images/image-mapper.js';

export interface AlbumsServiceDeps {
  prisma: PrismaClient;
  urls: PreviewUrlSource;
  /** Moneda de los precios (SITE_CURRENCY). */
  currency: string;
}

/** Campos de una foto que hacen falta para firmar su miniatura protegida. */
const COVER_SELECT = {
  id: true,
  status: true,
  thumbKey: true,
  previewKey: true,
  cleanThumbKey: true,
  cdnPreviews: true,
  isPaid: true,
} as const;

const ALBUM_SELECT = {
  id: true,
  slug: true,
  title: true,
  description: true,
  eventDate: true,
  isVisible: true,
  coverImageId: true,
  priceCents: true,
  creator: { select: { handle: true } },
  coverImage: { select: COVER_SELECT },
  // La más nueva publicada: portada si no se eligió una.
  images: {
    where: { status: 'PUBLISHED' },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 1,
    select: COVER_SELECT,
  },
  _count: { select: { images: { where: { status: 'PUBLISHED' } } } },
} satisfies Prisma.AlbumSelect;

type AlbumRow = Prisma.AlbumGetPayload<{ select: typeof ALBUM_SELECT }>;

/** Más recientes primero; los álbumes sin fecha, al final. */
const ALBUM_ORDER: Prisma.AlbumOrderByWithRelationInput[] = [
  { eventDate: { sort: 'desc', nulls: 'last' } },
  { createdAt: 'desc' },
];

const notFound = () => new HttpError(404, 'NOT_FOUND', 'Álbum no encontrado');
const slugTaken = () => conflict('SLUG_TAKEN', 'Ya hay un álbum con ese enlace');

/** "2026-03-14" → Date a medianoche UTC (la columna es DATE, sin hora). */
const toDate = (value: string) => new Date(`${value}T00:00:00Z`);

/** Fotos de pago del álbum que dependen de su precio (no tienen precio propio). */
const unpricedPaid = (albumId: string) =>
  ({ albumId, isPaid: true, priceCents: null }) satisfies Prisma.ImageWhereInput;

export function createAlbumsService({ prisma, urls, currency }: AlbumsServiceDeps) {
  async function toPublic(row: AlbumRow): Promise<PublicAlbum> {
    // La portada elegida solo cuenta si sigue publicada.
    const chosen = row.coverImage?.status === 'PUBLISHED' ? row.coverImage : null;
    const cover = chosen ?? row.images[0] ?? null;
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      description: row.description,
      eventDate: row.eventDate ? row.eventDate.toISOString().slice(0, 10) : null,
      coverUrl: cover ? await publicThumbUrl(cover, urls) : null,
      imageCount: row._count.images,
      creatorHandle: row.creator.handle,
      priceCents: row.priceCents,
      currency,
    };
  }

  async function toCreator(row: AlbumRow): Promise<CreatorAlbum> {
    return {
      ...(await toPublic(row)),
      isVisible: row.isVisible,
      coverImageId: row.coverImageId,
    };
  }

  async function findOwn(creatorId: string, albumId: string) {
    const album = await prisma.album.findFirst({
      where: { id: albumId, creatorId },
      select: { id: true },
    });
    if (!album) throw notFound();
    return album;
  }

  /** Slug libre a partir del nombre: "final", "final-2", "final-3"… */
  async function freeSlug(title: string): Promise<string> {
    const base = slugify(title) || 'evento';
    const taken = new Set(
      (
        await prisma.album.findMany({
          where: { slug: { startsWith: base } },
          select: { slug: true },
        })
      ).map((a) => a.slug),
    );
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) {
      const candidate = `${base.slice(0, 80 - String(n).length - 1)}-${String(n)}`;
      if (!taken.has(candidate)) return candidate;
    }
  }

  return {
    // ---------------- Público ----------------

    /** Álbumes visibles de fotógrafos activos (vacíos incluidos: "próximamente"). */
    async listPublic(): Promise<PublicAlbum[]> {
      const rows = await prisma.album.findMany({
        where: { isVisible: true, creator: { isActive: true } },
        orderBy: ALBUM_ORDER,
        select: ALBUM_SELECT,
      });
      return Promise.all(rows.map(toPublic));
    },

    /** Álbum visible por su slug. Devuelve también el id (para listar sus fotos). */
    async getPublic(slug: string): Promise<PublicAlbum> {
      const row = await prisma.album.findFirst({
        where: { slug, isVisible: true, creator: { isActive: true } },
        select: ALBUM_SELECT,
      });
      if (!row) throw notFound();
      return toPublic(row);
    },

    // ---------------- Panel del fotógrafo ----------------

    async listOwn(creatorId: string): Promise<CreatorAlbum[]> {
      const rows = await prisma.album.findMany({
        where: { creatorId },
        orderBy: ALBUM_ORDER,
        select: ALBUM_SELECT,
      });
      return Promise.all(rows.map(toCreator));
    },

    async create(creatorId: string, input: CreateAlbumInput): Promise<CreatorAlbum> {
      const slug = input.slug ?? (await freeSlug(input.title));
      try {
        const row = await prisma.album.create({
          data: {
            creatorId,
            slug,
            title: input.title,
            description: input.description === '' ? null : (input.description ?? null),
            eventDate: input.eventDate ? toDate(input.eventDate) : null,
            priceCents: input.priceCents ?? null,
          },
          select: ALBUM_SELECT,
        });
        return await toCreator(row);
      } catch (error) {
        if (isUniqueViolation(error)) throw slugTaken();
        throw error;
      }
    },

    async update(
      creatorId: string,
      albumId: string,
      input: UpdateAlbumInput,
    ): Promise<CreatorAlbum> {
      await findOwn(creatorId, albumId);
      if (input.coverImageId) {
        const image = await prisma.image.findFirst({
          where: { id: input.coverImageId, creatorId, albumId },
          select: { id: true },
        });
        if (!image)
          throw badRequest('COVER_NOT_IN_ALBUM', 'La portada tiene que ser una foto del álbum');
      }
      // Sin precio de evento, las fotos de pago que lo usaban no se podrían comprar.
      if (
        input.priceCents === null &&
        (await prisma.image.count({ where: unpricedPaid(albumId) }))
      ) {
        throw conflict(
          'PRICE_IN_USE',
          'Hay fotos de pago de este evento que usan su precio: ponéles precio propio antes de quitarlo',
        );
      }
      try {
        const row = await prisma.album.update({
          where: { id: albumId },
          data: {
            ...(input.title !== undefined && { title: input.title }),
            ...(input.slug !== undefined && { slug: input.slug }),
            ...(input.description !== undefined && {
              description: input.description === '' ? null : input.description,
            }),
            ...(input.eventDate !== undefined && {
              eventDate: input.eventDate ? toDate(input.eventDate) : null,
            }),
            ...(input.coverImageId !== undefined && { coverImageId: input.coverImageId }),
            ...(input.isVisible !== undefined && { isVisible: input.isVisible }),
            ...(input.priceCents !== undefined && { priceCents: input.priceCents }),
          },
          select: ALBUM_SELECT,
        });
        return await toCreator(row);
      } catch (error) {
        if (isUniqueViolation(error)) throw slugTaken();
        throw error;
      }
    },

    /**
     * Borra el álbum. Las fotos NO se borran: quedan sin álbum (FK con SET NULL). Las de pago
     * que usaban el precio del evento se quedan con ese precio como propio (siguen a la venta).
     */
    async remove(creatorId: string, albumId: string): Promise<void> {
      await findOwn(creatorId, albumId);
      await prisma.$transaction(async (tx) => {
        const [album] = await tx.$queryRaw<{ priceCents: number | null }[]>`
          SELECT price_cents AS "priceCents" FROM albums WHERE id = ${albumId}::uuid FOR UPDATE`;
        if (album && album.priceCents !== null) {
          await tx.image.updateMany({
            where: unpricedPaid(albumId),
            data: { priceCents: album.priceCents },
          });
        }
        await tx.album.delete({ where: { id: albumId } });
      });
    },

    /** Id de un álbum visible (para listar sus fotos). */
    async visibleId(slug: string): Promise<string> {
      const row = await prisma.album.findFirst({
        where: { slug, isVisible: true, creator: { isActive: true } },
        select: { id: true },
      });
      if (!row) throw notFound();
      return row.id;
    },
  };
}

export type AlbumsService = ReturnType<typeof createAlbumsService>;
