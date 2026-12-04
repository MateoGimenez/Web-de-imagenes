import type { PublicImage } from '@app/shared';
import { m } from 'motion/react';
import type { ReactNode } from 'react';
import { AccessMark } from '../../components/ui/Ticket';
import { IN_VIEW_ONCE, revealItemAt, staggerDelay, useEntrance } from '../../lib/motion';
import { useGridColumns } from '../../lib/use-grid-columns';
import { formatPhotoNumber } from './numbering';
import { accessLabel } from './price';

export interface GridItem {
  image: PublicImage;
  /** Número de "formación" (null si no aplica). */
  number: number | null;
  /** Línea extra debajo del título (p. ej. "Pagaste 7 coins"). */
  caption?: ReactNode;
}

/** La "formación": grilla de fotos numeradas, cada una con su precio o sello. */
export function PhotoGrid({
  items,
  onOpen,
  label,
}: {
  items: GridItem[];
  onOpen: (index: number) => void;
  label: string;
}) {
  const initial = useEntrance();
  // Mismos cortes que la grilla: 2 columnas, 3 desde md y 4 desde xl.
  const columns = useGridColumns(
    [
      [1280, 4],
      [768, 3],
    ],
    2,
  );
  return (
    <ul
      aria-label={label}
      className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4"
    >
      {items.map((item, index) => (
        // Cada foto aparece al entrar en pantalla, escalonada dentro de su fila, así las páginas
        // que se cargan después también entran en orden.
        <m.li
          key={item.image.id}
          variants={revealItemAt(staggerDelay(index % columns, 0.06))}
          initial={initial}
          whileInView="visible"
          viewport={IN_VIEW_ONCE}
        >
          <PhotoTile
            item={item}
            priority={index < columns}
            onOpen={() => {
              onOpen(index);
            }}
          />
        </m.li>
      ))}
    </ul>
  );
}

function PhotoTile({
  item,
  onOpen,
  priority,
}: {
  item: GridItem;
  onOpen: () => void;
  /** Primera fila: la miniatura se pide sin esperar a que se acerque. */
  priority: boolean;
}) {
  const { image, number, caption } = item;
  const numberText = number === null ? '' : `Nº ${formatPhotoNumber(number)}`;
  return (
    <div>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Ver foto ${numberText}: ${image.title}, ${accessLabel(image)}`}
        className="group block w-full text-left focus-visible:outline-offset-4"
      >
        <span className="relative block aspect-[3/2] overflow-hidden bg-paper-sunken transition-transform duration-150 ease-out group-active:scale-[0.985]">
          <img
            src={image.thumbUrl}
            alt=""
            // La primera fila se pide enseguida (en celular puede ser el LCP); el resto, al acercarse.
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            className="size-full object-cover transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:scale-[1.04]"
          />
        </span>
        <span className="flex items-center justify-between gap-2 border-b-2 border-ink py-2">
          {number !== null ? (
            <span className="text-3xl numeral sm:text-4xl">
              <span className="mr-0.5 align-top text-base">Nº</span>
              {formatPhotoNumber(number)}
            </span>
          ) : (
            <span />
          )}
          <AccessMark access={image.access} priceCoins={image.priceCoins} size="sm" />
        </span>
        <span className="block truncate pt-1.5 text-sm font-medium">{image.title}</span>
      </button>
      {caption && <div className="pt-0.5 text-sm text-ink-soft">{caption}</div>}
    </div>
  );
}

/** Esqueleto de la grilla mientras carga. */
export function PhotoGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-label="Cargando fotos"
      className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="animate-pulse">
          <div className="aspect-[3/2] bg-paper-sunken" />
          <div className="mt-2 h-8 w-16 bg-paper-sunken" />
        </div>
      ))}
    </div>
  );
}
