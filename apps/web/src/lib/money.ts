import { useSite } from '../features/site/use-site';

/** Moneda por defecto mientras carga /api/site. */
export const DEFAULT_CURRENCY = 'ARS';

/**
 * "$ 2.000" a partir de centavos enteros (nunca se opera con decimales). Los centavos solo se
 * muestran si el monto los tiene: los precios de las fotos suelen ser pesos enteros.
 */
export function formatPrice(cents: number, currency: string = DEFAULT_CURRENCY): string {
  const whole = cents % 100 === 0;
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents / 100);
}

/** Moneda del sitio (la de todos los precios). */
export function useCurrency(): string {
  return useSite().data?.currency ?? DEFAULT_CURRENCY;
}

/** Formateador con la moneda del sitio: `const price = usePriceFormatter(); price(200000)`. */
export function usePriceFormatter(): (cents: number) => string {
  const currency = useCurrency();
  return (cents) => formatPrice(cents, currency);
}

/** Pesos (texto del formulario, "2000" o "2.000,50") → centavos. null si no es un monto válido. */
export function parsePriceInput(text: string): number | null {
  const clean = text
    .trim()
    .replace(/\$/g, '')
    .replace(/\s/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean) * 100);
  return cents > 0 ? cents : null;
}
