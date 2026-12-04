import type { PublicImage } from '@app/shared';
import type { ReactNode } from 'react';
import { AccessMark } from '../../components/ui/Ticket';
import { Uncover } from '../../components/motion/Reveal';
import { staggerDelay } from '../../lib/motion';
import { useGridColumns } from '../../lib/use-grid-columns';
import { useCurrency } from '../../lib/money';
import { formatPhotoNumber } from './numbering';
import { accessLabel } from './price';
import { canAddToCart, useInCart } from '../cart/cart-store';
import { CartCornerToggle } from '../cart/CartToggle';

export interface GridItem {
  image: PublicImage;
  /** Número de "formación" (null si no aplica). */
  number: number | null;
  /** Línea extra debajo del título (p. ej. "Pagaste $ 2.000"). */
  caption?: ReactNode;
}

const GRID =
  'grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-8 sm:gap-y-14 md:grid-cols-3 xl:grid-cols-4';

/** La muestra: copias enmarcadas y colgadas en fila, cada una con su cartela. */
export function PhotoGrid({
  items,
  onOpen,
  label,
  selectable = false,
}: {
  items: GridItem[];
  onOpen: (index: number) => void;
  label: string;
  /** Muestra el botón para sumar cada foto bloqueada al carrito. */
  selectable?: boolean;
}) {
  // Mismos cortes que la grilla: 2 columnas, 3 desde md y 4 desde xl.
  const columns = useGridColumns(
    [
      [1280, 4],
      [768, 3],
    ],
    2,
  );
  return (
    <ul aria-label={label} className={GRID}>
      {items.map((item, index) => (
        // Cada foto aparece al entrar en pantalla, escalonada dentro de su fila, así las páginas
        // que se cargan después también entran en orden.
        <Uncover as="li" key={item.image.id} delay={staggerDelay(index % columns, 0.08)}>
          <PhotoTile
            item={item}
            priority={index < columns}
            selectable={selectable}
            onOpen={() => {
              onOpen(index);
            }}
          />
        </Uncover>
      ))}
    </ul>
  );
}

function PhotoTile({
  item,
  onOpen,
  priority,
  selectable,
}: {
  item: GridItem;
  selectable: boolean;
  onOpen: () => void;
  /** Primera fila: la miniatura se pide sin esperar a que se acerque. */
  priority: boolean;
}) {
  const { image, number, caption } = item;
  const numberText = number === null ? '' : `Nº ${formatPhotoNumber(number)}`;
  const withToggle = selectable && canAddToCart(image);
  const inCart = useInCart(image.id);
  const currency = useCurrency();
  return (
    <div className="relative">
      {withToggle && <CartCornerToggle image={image} number={number} />}
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Ver foto ${numberText}: ${image.title}, ${accessLabel(image, currency)}${inCart ? ', en el carrito' : ''}`}
        className="group block w-full text-left focus-visible:outline-offset-4"
      >
        {/* La copia: marco blanco con paspartú, colgada con la sombra suave de la luz de riel. */}
        <span
          className={`block border bg-paper-raised p-1.5 shadow-[0_14px_26px_-18px_oklch(0_0_0/0.45)] transition-[transform,box-shadow] duration-500 ease-[var(--ease-out-expo)] group-hover:-translate-y-1 group-hover:shadow-[0_26px_40px_-22px_oklch(0_0_0/0.5)] group-active:translate-y-0 sm:p-2.5 ${inCart ? 'border-ink ring-1 ring-ink' : 'border-line'}`}
        >
          <span className="relative block aspect-[3/2] overflow-hidden bg-paper-sunken">
            <img
              src={image.thumbUrl}
              alt=""
              // La primera fila se pide enseguida (en celular puede ser el LCP); el resto, al acercarse.
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
              className="size-full object-cover transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.03]"
            />
          </span>
        </span>
        {/* La cartela: número de inventario, título y estado. */}
        <span className="mt-3 flex flex-col items-start gap-2 sm:flex-row sm:justify-between sm:gap-3">
          <span className="min-w-0">
            {number !== null && (
              <span className="block text-xs font-semibold text-ink-muted tabular-nums">
                {numberText}
              </span>
            )}
            <span className="line-clamp-2 block text-sm font-medium decoration-1 underline-offset-4 group-hover:underline">
              {image.title}
            </span>
          </span>
          <AccessMark access={image.access} priceCents={image.priceCents} size="sm" />
        </span>
      </button>
      {caption && <div className="pt-1 text-sm text-ink-soft">{caption}</div>}
    </div>
  );
}

/** Esqueleto de la grilla mientras carga (misma geometría que las copias). */
export function PhotoGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div role="status" aria-label="Cargando fotos" className={GRID}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="animate-pulse">
          <div className="border border-line bg-paper-raised p-1.5 sm:p-2.5">
            <div className="aspect-[3/2] bg-paper-sunken" />
          </div>
          <div className="mt-3 h-3 w-10 bg-paper-sunken" />
          <div className="mt-1.5 h-4 w-2/3 bg-paper-sunken" />
        </div>
      ))}
    </div>
  );
}
