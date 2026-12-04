import type { PublicImage } from '@app/shared';
import { DEFAULT_CURRENCY, formatPrice } from '../../lib/money';

/** Etiqueta de precio: "Gratis" o "$ 2.000". */
export function priceLabel(
  image: Pick<PublicImage, 'isPaid' | 'priceCents'>,
  currency: string = DEFAULT_CURRENCY,
): string {
  if (!image.isPaid || image.priceCents === null) return 'Gratis';
  return formatPrice(image.priceCents, currency);
}

/** ¿Quien mira puede pedir el original? (la API lo vuelve a verificar igual). */
export function canOpenOriginal(image: Pick<PublicImage, 'access'>): boolean {
  return image.access !== 'locked';
}

/** Estado de la foto en palabras (para lectores de pantalla y textos de ayuda). */
export function accessLabel(
  image: Pick<PublicImage, 'access' | 'priceCents'>,
  currency: string = DEFAULT_CURRENCY,
): string {
  switch (image.access) {
    case 'free':
      return 'gratis';
    case 'owner':
      return 'es tu foto';
    case 'unlocked':
      return 'ya es tuya';
    case 'locked':
      return `cuesta ${formatPrice(image.priceCents ?? 0, currency)}`;
  }
}
