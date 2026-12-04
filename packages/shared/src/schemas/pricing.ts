import { z } from 'zod';

/**
 * Precios de las fotos en la moneda del sitio (SITE_CURRENCY, ARS por defecto), siempre en
 * centavos enteros. Nunca float.
 */
export const MAX_PRICE_CENTS = 100_000_000_00;

export const priceCentsSchema = z
  .number({ error: 'El precio tiene que ser un número' })
  .int('El precio va en centavos enteros')
  .positive('El precio tiene que ser mayor que 0')
  .max(MAX_PRICE_CENTS, 'El precio es demasiado alto');

/** Descuento por cantidad: desde `minPhotos` fotos en el carrito, `percent` % menos. */
export const discountTierSchema = z
  .object({
    minPhotos: z.number().int().min(2, 'Desde 2 fotos o más').max(500),
    percent: z.number().int().min(1, 'Mínimo 1 %').max(90, 'Máximo 90 %'),
  })
  .strict();
export type DiscountTier = z.infer<typeof discountTierSchema>;

/**
 * Escalones de descuento, ordenados: cada uno pide más fotos y da más descuento que el anterior.
 * Vacío = sin descuentos.
 */
export const discountTiersSchema = z
  .array(discountTierSchema)
  .max(5, 'Hasta 5 escalones')
  .refine(
    (tiers) =>
      tiers.every(
        (tier, i) =>
          i === 0 ||
          (tier.minPhotos > (tiers[i - 1]?.minPhotos ?? 0) &&
            tier.percent > (tiers[i - 1]?.percent ?? 0)),
      ),
    'Cada escalón tiene que pedir más fotos y dar más descuento que el anterior',
  );

export interface CartQuote {
  count: number;
  subtotalCents: number;
  /** Porcentaje aplicado (0 = sin descuento). */
  discountPercent: number;
  discountCents: number;
  totalCents: number;
  /** Próximo escalón que se puede alcanzar sumando fotos (null si ya está en el máximo). */
  nextTier: (DiscountTier & { missing: number }) | null;
}

/**
 * Cotiza un carrito. La usan la web (para mostrar el total) y la API (para cobrar): el
 * descuento se redondea hacia abajo a la unidad entera de la moneda (nunca cobra centavos sueltos).
 */
export function quoteCart(
  pricesCents: readonly number[],
  tiers: readonly DiscountTier[],
): CartQuote {
  const count = pricesCents.length;
  const subtotalCents = pricesCents.reduce((sum, price) => sum + price, 0);
  const sorted = [...tiers].sort((a, b) => a.minPhotos - b.minPhotos);
  const applied = sorted.filter((tier) => count >= tier.minPhotos).at(-1);
  const discountPercent = applied?.percent ?? 0;
  const discountCents = Math.floor((subtotalCents * discountPercent) / 100 / 100) * 100;
  const next = sorted.find((tier) => tier.minPhotos > count);
  return {
    count,
    subtotalCents,
    discountPercent,
    discountCents,
    totalCents: subtotalCents - discountCents,
    nextTier: next ? { ...next, missing: next.minPhotos - count } : null,
  };
}
