import type { SiteImage, SiteImageSlot } from '@app/shared';
import type { StockPhoto } from '../../config/stock-photos';

/** Una foto tal como la muestra la web: la del dueño o, si su lugar está vacío, una de muestra. */
export interface ShownPhoto {
  key: string;
  src: string;
  alt: string;
  /** Deporte (en "Deportes que cubro") o título de la copia (en la galería). */
  label: string | null;
  /** true = foto de muestra (stock): se marca como "Foto ilustrativa". */
  illustrative: boolean;
  /** Autor de la foto de muestra (null en las del dueño). */
  author: string | null;
}

/** Fotos del dueño en un lugar de la web, en su orden. */
export function imagesForSlot(images: readonly SiteImage[], slot: SiteImageSlot): SiteImage[] {
  return images
    .filter((image) => image.slot === slot)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

export function fromSiteImage(image: SiteImage): ShownPhoto {
  return {
    key: image.id,
    src: image.url,
    alt: image.alt,
    label: image.label,
    illustrative: false,
    author: null,
  };
}

export function fromStock(photo: StockPhoto): ShownPhoto {
  return {
    key: photo.src,
    src: photo.src,
    alt: photo.alt,
    label: photo.sport,
    illustrative: true,
    author: photo.author,
  };
}

/**
 * Las fotos que se muestran en un lugar: las del dueño si cargó alguna; si no, las de muestra.
 * Mientras /api/site carga (`images` undefined) no muestra nada, así no aparece una foto de muestra
 * que después cambia por la del dueño.
 */
export function photosForSlot(
  images: readonly SiteImage[] | undefined,
  slot: SiteImageSlot,
  fallback: readonly StockPhoto[],
): ShownPhoto[] {
  if (images === undefined) return [];
  const own = imagesForSlot(images, slot);
  return own.length > 0 ? own.map(fromSiteImage) : fallback.map(fromStock);
}
