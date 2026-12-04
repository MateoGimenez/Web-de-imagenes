import type { CreatorImage, ImageAccess, ImageStatus, PublicImage } from '@app/shared';
import type { ObjectStorage } from '../../lib/storage/object-storage.js';
import { effectivePrice } from './pricing.js';

/**
 * Campos que se leen de la base para armar la respuesta pública.
 * `originalKey` NO está acá a propósito: así es imposible devolverlo por error.
 */
export const PUBLIC_IMAGE_SELECT = {
  id: true,
  creatorId: true,
  title: true,
  description: true,
  isPaid: true,
  priceCents: true,
  album: { select: { priceCents: true } },
  width: true,
  height: true,
  thumbKey: true,
  previewKey: true,
  cleanThumbKey: true,
  cdnPreviews: true,
  status: true,
  createdAt: true,
  albumId: true,
  creator: { select: { handle: true } },
} as const;

export interface PublicImageRow {
  id: string;
  creatorId: string;
  title: string;
  description: string | null;
  isPaid: boolean;
  /** Precio propio (null = el del evento). */
  priceCents: number | null;
  album: { priceCents: number | null } | null;
  width: number | null;
  height: number | null;
  thumbKey: string | null;
  previewKey: string | null;
  cleanThumbKey: string | null;
  cdnPreviews: boolean;
  status: ImageStatus;
  createdAt: Date;
  albumId: string | null;
  creator: { handle: string };
}

/**
 * Miniatura a mostrar: la limpia (sin marca de agua) solo para el creador y para quien la
 * desbloqueó; el resto ve la protegida. Las gratis no tienen limpia: su miniatura ya lo es.
 */
export function thumbKeyFor(
  row: Pick<PublicImageRow, 'thumbKey' | 'cleanThumbKey'>,
  access: ImageAccess,
): string | null {
  const canSeeClean = access === 'owner' || access === 'unlocked';
  return canSeeClean && row.cleanThumbKey ? row.cleanThumbKey : row.thumbKey;
}

/** De dónde salen las URLs de miniaturas y vistas previas. */
export interface PreviewUrlSource {
  storage: ObjectStorage;
  ttlSeconds: number;
  /** Dirección pública del CDN de vistas previas; null = todo con URLs firmadas. */
  cdnBaseUrl: string | null;
}

/**
 * ¿Esta clave está copiada en el CDN público? Solo la miniatura y la vista previa PROTEGIDAS
 * de una foto de pago ya publicada en el CDN. La limpia y el original, nunca.
 */
export function isOnCdn(
  row: Pick<PublicImageRow, 'cdnPreviews' | 'isPaid' | 'thumbKey' | 'previewKey' | 'cleanThumbKey'>,
  key: string,
): boolean {
  return (
    row.cdnPreviews &&
    row.isPaid &&
    key !== row.cleanThumbKey &&
    (key === row.thumbKey || key === row.previewKey)
  );
}

type CdnRow = Pick<
  PublicImageRow,
  'cdnPreviews' | 'isPaid' | 'thumbKey' | 'previewKey' | 'cleanThumbKey'
>;

function previewUrl(row: CdnRow, key: string, source: PreviewUrlSource): Promise<string> {
  if (source.cdnBaseUrl && isOnCdn(row, key)) {
    return Promise.resolve(`${source.cdnBaseUrl}/${key}`);
  }
  // La limpia también se firma "reutilizable" (para que el navegador la cachee): solo la
  // recibe quien puede verla y vence en minutos, igual que el resto.
  return source.storage.signedUrl(key, source.ttlSeconds, { reusable: true });
}

/**
 * Miniatura PROTEGIDA (la que ve cualquiera) de una foto, para portadas de álbum.
 * Nunca la limpia: la portada la ve gente que no compró la foto.
 */
export function publicThumbUrl(
  row: Pick<
    PublicImageRow,
    'id' | 'thumbKey' | 'previewKey' | 'cleanThumbKey' | 'cdnPreviews' | 'isPaid'
  >,
  source: PreviewUrlSource,
): Promise<string | null> {
  if (!row.thumbKey) return Promise.resolve(null);
  return previewUrl(row, row.thumbKey, source);
}

/**
 * Miniatura de una foto según quién mira: la limpia si es suya o la compró, la protegida si no.
 * Para comprobantes y pedidos (no exige que la foto tenga vista previa).
 */
export function thumbUrlFor(
  row: CdnRow,
  access: ImageAccess,
  source: PreviewUrlSource,
): Promise<string | null> {
  const key = thumbKeyFor(row, access);
  return key ? previewUrl(row, key, source) : Promise.resolve(null);
}

export async function toPublicImage(
  row: PublicImageRow,
  access: ImageAccess,
  source: PreviewUrlSource,
): Promise<PublicImage> {
  const thumbKey = thumbKeyFor(row, access);
  if (!thumbKey || !row.previewKey) {
    throw new Error(`La imagen ${row.id} no tiene versiones públicas`);
  }
  const [thumbUrl, previewUrlValue] = await Promise.all([
    previewUrl(row, thumbKey, source),
    previewUrl(row, row.previewKey, source),
  ]);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    isPaid: row.isPaid,
    priceCents: effectivePrice(row),
    width: row.width,
    height: row.height,
    thumbUrl,
    previewUrl: previewUrlValue,
    createdAt: row.createdAt.toISOString(),
    creatorHandle: row.creator.handle,
    albumId: row.albumId,
    access,
  };
}

export async function toCreatorImage(
  row: PublicImageRow & { sizeBytes: number; _count: { unlocks: number } },
  source: PreviewUrlSource,
): Promise<CreatorImage> {
  return {
    ...(await toPublicImage(row, 'owner', source)),
    status: row.status,
    sizeBytes: row.sizeBytes,
    unlockCount: row._count.unlocks,
    customPriceCents: row.priceCents,
  };
}
