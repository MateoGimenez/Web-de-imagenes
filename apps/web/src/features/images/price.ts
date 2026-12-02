import type { PublicImage } from '@app/shared';

/** Etiqueta de precio: "Gratis" o "25 coins". */
export function priceLabel(image: Pick<PublicImage, 'isPaid' | 'priceCoins'>): string {
  if (!image.isPaid) return 'Gratis';
  const coins = image.priceCoins ?? 0;
  return `${String(coins)} ${coins === 1 ? 'coin' : 'coins'}`;
}

/** ¿Quien mira puede pedir el original? (la API lo vuelve a verificar igual). */
export function canOpenOriginal(image: Pick<PublicImage, 'access'>): boolean {
  return image.access !== 'locked';
}
