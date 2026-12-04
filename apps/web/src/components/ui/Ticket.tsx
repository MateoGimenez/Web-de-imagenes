import type { ImageAccess } from '@app/shared';
import { usePriceFormatter } from '../../lib/money';

type Size = 'sm' | 'md' | 'lg';

/** Medidas de cartela (alto, relleno, cuerpo). Iguales para todas las marcas: se alinean. */
const CARTELA: Record<Size, string> = {
  sm: 'h-6 gap-1.5 px-2 text-xs',
  md: 'h-8 gap-2 px-2.5 text-sm',
  lg: 'h-11 gap-2.5 px-4 text-lg',
};
const DOT: Record<Size, string> = { sm: 'size-2', md: 'size-2.5', lg: 'size-3.5' };

/**
 * Cartela de precio: el papelito impreso que acompaña cada copia en una muestra, con el precio
 * en la moneda del sitio. `tearing` la levanta y la saca al comprarla (después aparece el punto
 * rojo).
 */
export function PriceTicket({
  cents,
  size = 'md',
  tearing = false,
}: {
  cents: number;
  size?: Size;
  tearing?: boolean;
}) {
  const price = usePriceFormatter();
  return (
    <span
      className={`inline-flex shrink-0 items-center border border-line bg-ticket font-semibold whitespace-nowrap text-night tabular-nums shadow-[0_1px_2px_oklch(0_0_0/0.06)] ${CARTELA[size]} ${tearing ? 'animate-stub-tear' : ''}`}
    >
      {price(cents)}
    </span>
  );
}

/**
 * Marca de estado en cartela. `club` es la de "vendida": lleva el punto rojo de las galerías
 * (el único rojo del sitio, siempre con ese significado). `ink` es neutra; `light`, sobre oscuro.
 */
export function Stamp({
  children,
  tone = 'club',
  animate = false,
  size = 'md',
}: {
  children: string;
  tone?: 'club' | 'ink' | 'light';
  animate?: boolean;
  size?: Size;
}) {
  const tones = {
    club: 'border-line bg-ticket text-night',
    ink: 'border-line bg-ticket text-ink-soft',
    light: 'border-paper/40 bg-night/60 text-paper',
  } as const;
  return (
    <span
      className={`inline-flex shrink-0 items-center border font-semibold whitespace-nowrap ${tones[tone]} ${CARTELA[size]}`}
    >
      {tone !== 'ink' && (
        <span
          aria-hidden
          className={`shrink-0 rounded-full bg-sold ${DOT[size]} ${animate ? 'animate-stamp-in' : ''}`}
        />
      )}
      {children}
    </span>
  );
}

/** Estado de una foto en su cartela: gratis, precio, tuya (la compraste) o tu foto (sos el autor). */
export function AccessMark({
  access,
  priceCents,
  size = 'md',
  onDark = false,
}: {
  access: ImageAccess;
  /** Precio efectivo de la foto (null si es gratis). */
  priceCents: number | null;
  size?: Size;
  onDark?: boolean;
}) {
  switch (access) {
    case 'locked':
      return <PriceTicket cents={priceCents ?? 0} size={size} />;
    case 'unlocked':
      return (
        <Stamp size={size} tone={onDark ? 'light' : 'club'}>
          Tuya
        </Stamp>
      );
    case 'owner':
      return (
        <Stamp size={size} tone={onDark ? 'light' : 'ink'}>
          Tu foto
        </Stamp>
      );
    case 'free':
      return (
        <span
          className={`inline-flex shrink-0 items-center border font-semibold whitespace-nowrap ${onDark ? 'border-paper/40 text-paper' : 'border-line bg-ticket text-ink-soft'} ${CARTELA[size]}`}
        >
          Gratis
        </span>
      );
  }
}
