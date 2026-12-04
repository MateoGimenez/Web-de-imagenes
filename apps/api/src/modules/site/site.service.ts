import { randomUUID } from 'node:crypto';
import {
  type CreateSiteImageFields,
  type DiscountTier,
  discountTiersSchema,
  SITE_IMAGE_LIMITS,
  SITE_IMAGE_SLOTS,
  type SiteImage,
  type SiteImageSlot,
  type SiteInfo,
  type UpdateSiteImageInput,
} from '@app/shared';
import type { SiteConfig } from '../../config/app-config.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { conflict, HttpError } from '../../lib/http-error.js';
import type { Logger } from '../../lib/logger.js';
import { isRecordNotFound } from '../../lib/prisma.js';
import type { ObjectStorage } from '../../lib/storage/object-storage.js';
import { processSiteImage } from '../images/image-processing.js';

export interface SiteServiceDeps {
  prisma: PrismaClient;
  storage: ObjectStorage;
  logger: Logger;
  site: SiteConfig;
  creatorSignup: 'admin' | 'open';
  maxImagePixels: number;
  /** Vida de las URLs de las fotos (se firman "reutilizables", como las miniaturas). */
  urlTtlSeconds: number;
}

const SITE_IMAGE_SELECT = {
  id: true,
  slot: true,
  storageKey: true,
  alt: true,
  label: true,
  sortOrder: true,
  width: true,
  height: true,
} as const;

interface SiteImageRow {
  id: string;
  slot: string;
  storageKey: string;
  alt: string;
  label: string | null;
  sortOrder: number;
  width: number | null;
  height: number | null;
}

const SETTINGS_ID = 1;
const slotOrder = (slot: string) => SITE_IMAGE_SLOTS.indexOf(slot as SiteImageSlot);
const imageNotFound = () => new HttpError(404, 'NOT_FOUND', 'Foto no encontrada');

/**
 * Lo que el dueño configura de la web desde el panel: las fotos de cada lugar (galería del
 * inicio, cobertura, deportes, ingreso) y los descuentos por cantidad.
 */
export function createSiteService({
  prisma,
  storage,
  logger,
  site,
  creatorSignup,
  maxImagePixels,
  urlTtlSeconds,
}: SiteServiceDeps) {
  async function toSiteImage(row: SiteImageRow): Promise<SiteImage> {
    return {
      id: row.id,
      slot: row.slot as SiteImageSlot,
      url: await storage.signedUrl(row.storageKey, urlTtlSeconds, { reusable: true }),
      alt: row.alt,
      label: row.label,
      sortOrder: row.sortOrder,
      width: row.width,
      height: row.height,
    };
  }

  /** Todas las fotos, ordenadas por lugar y por su orden dentro del lugar. */
  async function listImages(): Promise<SiteImage[]> {
    const rows = await prisma.siteImage.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: SITE_IMAGE_SELECT,
    });
    rows.sort((a, b) => slotOrder(a.slot) - slotOrder(b.slot));
    return Promise.all(rows.map(toSiteImage));
  }

  async function deleteQuietly(key: string): Promise<void> {
    await storage.delete([key]).catch((error: unknown) => {
      logger.error({ err: error, key }, 'No se pudo borrar una foto de la web');
    });
  }

  /**
   * Descuentos vigentes. Si lo guardado no es válido (no debería pasar: se valida al
   * guardar), no se aplica ningún descuento.
   */
  async function discountTiers(): Promise<DiscountTier[]> {
    const row = await prisma.siteSettings.findUnique({
      where: { id: SETTINGS_ID },
      select: { discountTiers: true },
    });
    if (!row) return [];
    const parsed = discountTiersSchema.safeParse(row.discountTiers);
    if (!parsed.success) {
      logger.error({ tiers: row.discountTiers }, 'Descuentos guardados inválidos: se ignoran');
      return [];
    }
    return parsed.data;
  }

  /** El fotógrafo del sitio: el primer perfil activo (lo crea un admin). */
  function photographer() {
    return prisma.creatorProfile.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true, handle: true },
    });
  }

  return {
    discountTiers,
    photographer,

    async updateDiscountTiers(tiers: DiscountTier[]): Promise<DiscountTier[]> {
      const sorted = [...tiers].sort((a, b) => a.minPhotos - b.minPhotos);
      await prisma.siteSettings.upsert({
        where: { id: SETTINGS_ID },
        create: { id: SETTINGS_ID, discountTiers: sorted },
        update: { discountTiers: sorted },
      });
      return sorted;
    },

    /** GET /api/site */
    async info(): Promise<SiteInfo> {
      const [owner, tiers, images] = await Promise.all([
        photographer(),
        discountTiers(),
        listImages(),
      ]);
      return {
        whatsappNumber: site.whatsappNumber,
        photographerHandle: owner?.handle ?? null,
        creatorSignupOpen: creatorSignup === 'open',
        currency: site.currency,
        discountTiers: tiers,
        images,
      };
    },

    listImages,

    /** Procesa la foto (sin marca de agua), la sube y la agrega al final de su lugar. */
    async createImage(file: Buffer, fields: CreateSiteImageFields): Promise<SiteImage> {
      const limit = SITE_IMAGE_LIMITS[fields.slot];
      const full = () =>
        conflict(
          'SLOT_FULL',
          limit === 1
            ? 'Ese lugar ya tiene su foto: borrala o reemplazala primero'
            : `Ese lugar admite hasta ${String(limit)} fotos`,
        );
      // Antes de procesar: no tiene sentido trabajar una foto que no entra.
      if ((await prisma.siteImage.count({ where: { slot: fields.slot } })) >= limit) throw full();

      const processed = await processSiteImage(file, maxImagePixels);
      const key = `site/${fields.slot}/${randomUUID()}.webp`;
      await storage.put(key, processed.body, 'image/webp');
      try {
        const row = await prisma.$transaction(async (tx) => {
          // Bloqueo por lugar: dos subidas a la vez no pasan juntas el límite.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`site_images:${fields.slot}`}))`;
          const current = await tx.siteImage.aggregate({
            where: { slot: fields.slot },
            _count: { _all: true },
            _max: { sortOrder: true },
          });
          if (current._count._all >= limit) throw full();
          return tx.siteImage.create({
            data: {
              slot: fields.slot,
              storageKey: key,
              alt: fields.alt,
              label: fields.label,
              sortOrder: (current._max.sortOrder ?? -1) + 1,
              width: processed.width,
              height: processed.height,
            },
            select: SITE_IMAGE_SELECT,
          });
        });
        return await toSiteImage(row);
      } catch (error) {
        await deleteQuietly(key);
        throw error;
      }
    },

    async updateImage(imageId: string, input: UpdateSiteImageInput): Promise<SiteImage> {
      try {
        const row = await prisma.siteImage.update({
          where: { id: imageId },
          data: {
            ...(input.alt !== undefined && { alt: input.alt }),
            ...(input.label !== undefined && { label: input.label === '' ? null : input.label }),
            ...(input.sortOrder !== undefined && { sortOrder: input.sortOrder }),
          },
          select: SITE_IMAGE_SELECT,
        });
        return await toSiteImage(row);
      } catch (error) {
        if (isRecordNotFound(error)) throw imageNotFound();
        throw error;
      }
    },

    async removeImage(imageId: string): Promise<void> {
      try {
        const row = await prisma.siteImage.delete({
          where: { id: imageId },
          select: { storageKey: true },
        });
        await deleteQuietly(row.storageKey);
      } catch (error) {
        if (isRecordNotFound(error)) throw imageNotFound();
        throw error;
      }
    },
  };
}

export type SiteService = ReturnType<typeof createSiteService>;
