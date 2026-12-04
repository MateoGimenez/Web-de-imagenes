import type { UnlockedImage } from '@app/shared';

/** El evento de una foto comprada, tal como viene en "Mis fotos". */
export type PhotoEvent = NonNullable<UnlockedImage['album']>;

/** Las fotos compradas de un evento (o las sueltas, sin evento). */
export interface PhotoGroup {
  key: string;
  /** null = fotos sin evento. */
  album: PhotoEvent | null;
  photos: UnlockedImage[];
  /** Última compra del grupo: ordena los eventos (lo más reciente arriba). */
  lastUnlockedAt: string;
}

const LOOSE_KEY = 'sueltas';

/**
 * Agrupa las fotos compradas por evento (aunque el evento hoy esté oculto). Los eventos van de
 * la compra más reciente a la más vieja; adentro, las fotos en el orden en que se sacaron (como
 * en el evento). Las fotos sin evento van juntas al final.
 */
export function groupByEvent(photos: readonly UnlockedImage[]): PhotoGroup[] {
  const groups = new Map<string, PhotoGroup>();

  for (const photo of photos) {
    const key = photo.album ? `evento:${photo.album.slug}` : LOOSE_KEY;
    const group = groups.get(key);
    if (group) {
      group.photos.push(photo);
      if (photo.unlockedAt > group.lastUnlockedAt) group.lastUnlockedAt = photo.unlockedAt;
    } else {
      groups.set(key, {
        key,
        album: photo.album,
        photos: [photo],
        lastUnlockedAt: photo.unlockedAt,
      });
    }
  }

  const sorted = [...groups.values()].sort((a, b) => {
    if ((a.key === LOOSE_KEY) !== (b.key === LOOSE_KEY)) return a.key === LOOSE_KEY ? 1 : -1;
    return b.lastUnlockedAt.localeCompare(a.lastUnlockedAt);
  });
  for (const group of sorted) {
    group.photos.sort((a, b) => a.image.createdAt.localeCompare(b.image.createdAt));
  }
  return sorted;
}
