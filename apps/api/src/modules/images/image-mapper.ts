import type { CreatorImage, ImageAccess, ImageStatus, PublicImage } from '@app/shared';
import type { ObjectStorage } from '../../lib/storage/object-storage.js';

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
  priceCoins: true,
  width: true,
  height: true,
  thumbKey: true,
  previewKey: true,
  status: true,
  createdAt: true,
  creator: { select: { handle: true } },
} as const;

export interface PublicImageRow {
  id: string;
  creatorId: string;
  title: string;
  description: string | null;
  isPaid: boolean;
  priceCoins: number | null;
  width: number | null;
  height: number | null;
  thumbKey: string | null;
  previewKey: string | null;
  status: ImageStatus;
  createdAt: Date;
  creator: { handle: string };
}

export async function toPublicImage(
  row: PublicImageRow,
  access: ImageAccess,
  storage: ObjectStorage,
  ttlSeconds: number,
): Promise<PublicImage> {
  if (!row.thumbKey || !row.previewKey) {
    throw new Error(`La imagen ${row.id} no tiene versiones públicas`);
  }
  const [thumbUrl, previewUrl] = await Promise.all([
    storage.signedUrl(row.thumbKey, ttlSeconds, { reusable: true }),
    storage.signedUrl(row.previewKey, ttlSeconds, { reusable: true }),
  ]);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    isPaid: row.isPaid,
    priceCoins: row.priceCoins,
    width: row.width,
    height: row.height,
    thumbUrl,
    previewUrl,
    createdAt: row.createdAt.toISOString(),
    creatorHandle: row.creator.handle,
    access,
  };
}

export async function toCreatorImage(
  row: PublicImageRow & { sizeBytes: number; _count: { unlocks: number } },
  storage: ObjectStorage,
  ttlSeconds: number,
): Promise<CreatorImage> {
  return {
    ...(await toPublicImage(row, 'owner', storage, ttlSeconds)),
    status: row.status,
    sizeBytes: row.sizeBytes,
    unlockCount: row._count.unlocks,
  };
}
