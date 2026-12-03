import type { PublicImage } from '@app/shared';
import { formatCoins } from '../wallet/format';

/** Etiqueta de precio: "Gratis" o "25 coins". */
export function priceLabel(image: Pick<PublicImage, 'isPaid' | 'priceCoins'>): string {
  if (!image.isPaid) return 'Gratis';
  return formatCoins(image.priceCoins ?? 0);
}

/** ¿Quien mira puede pedir el original? (la API lo vuelve a verificar igual). */
export function canOpenOriginal(image: Pick<PublicImage, 'access'>): boolean {
  return image.access !== 'locked';
}

/** Estado de la foto en palabras (para lectores de pantalla y textos de ayuda). */
export function accessLabel(image: Pick<PublicImage, 'access' | 'priceCoins'>): string {
  switch (image.access) {
    case 'free':
      return 'gratis';
    case 'owner':
      return 'es tu foto';
    case 'unlocked':
      return 'ya es tuya';
    case 'locked':
      return `se desbloquea por ${formatCoins(image.priceCoins ?? 0)}`;
  }
}
