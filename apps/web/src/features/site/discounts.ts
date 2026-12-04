import type { DiscountTier } from '@app/shared';

const count = new Intl.NumberFormat('es-AR');

/** "10 % menos desde 3 fotos". */
export function tierLabel(tier: DiscountTier): string {
  return `${count.format(tier.percent)} % menos desde ${count.format(tier.minPhotos)} fotos`;
}

/** Escalones de menor a mayor (el orden en que se alcanzan). */
export function sortedTiers(tiers: readonly DiscountTier[]): DiscountTier[] {
  return [...tiers].sort((a, b) => a.minPhotos - b.minPhotos);
}

/**
 * Resumen en una frase para textos corridos: "10 % menos desde 3 fotos y 20 % menos desde 6".
 * null si no hay descuentos.
 */
export function tiersSentence(tiers: readonly DiscountTier[]): string | null {
  const sorted = sortedTiers(tiers);
  const [first, ...rest] = sorted;
  if (!first) return null;
  const tail = rest.map(
    (tier) => `${count.format(tier.percent)} % menos desde ${count.format(tier.minPhotos)}`,
  );
  const parts = [tierLabel(first), ...tail];
  if (parts.length === 1) return parts[0] ?? null;
  return `${parts.slice(0, -1).join(', ')} y ${parts.at(-1) ?? ''}`;
}
