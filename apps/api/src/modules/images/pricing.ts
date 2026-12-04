/** Datos de una foto para saber cuánto cuesta hoy. */
export interface PricedImage {
  isPaid: boolean;
  /** Precio propio de la foto (null = usa el de su evento). */
  priceCents: number | null;
  album: { priceCents: number | null } | null;
}

/**
 * Precio que se cobra hoy por una foto: el propio o, si no tiene, el de su evento.
 * null si es gratis o si es de pago pero no tiene precio (no se puede comprar hasta que el
 * fotógrafo le ponga uno).
 */
export function effectivePrice(image: PricedImage): number | null {
  if (!image.isPaid) return null;
  return image.priceCents ?? image.album?.priceCents ?? null;
}

/** Lo que hay que leer de la base para calcular el precio efectivo. */
export const PRICE_SELECT = {
  isPaid: true,
  priceCents: true,
  album: { select: { priceCents: true } },
} as const;
