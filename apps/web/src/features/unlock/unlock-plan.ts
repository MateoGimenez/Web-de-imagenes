import type { CoinPackage } from '@app/shared';

export interface UnlockPlan {
  canAfford: boolean;
  /** Saldo después de desbloquear (solo si alcanza). */
  remaining: number;
  /** Coins que faltan (0 si alcanza). */
  missing: number;
}

/** ¿Alcanza el saldo para desbloquear? Todo en enteros. */
export function planUnlock(priceCoins: number, balanceCoins: number): UnlockPlan {
  const canAfford = balanceCoins >= priceCoins;
  return {
    canAfford,
    remaining: canAfford ? balanceCoins - priceCoins : balanceCoins,
    missing: canAfford ? 0 : priceCoins - balanceCoins,
  };
}

/**
 * Paquetes ordenados de menor a mayor, marcando cuáles cubren lo que falta.
 * El recomendado es el más barato que alcanza (o el más grande si ninguno alcanza).
 */
export function suggestPackages(
  packages: readonly CoinPackage[],
  missing: number,
): { pack: CoinPackage; covers: boolean; recommended: boolean }[] {
  const sorted = [...packages].sort((a, b) => a.coins - b.coins);
  const firstCovering = sorted.find((p) => p.coins >= missing);
  const recommended = firstCovering ?? sorted.at(-1);
  return sorted.map((pack) => ({
    pack,
    covers: pack.coins >= missing,
    recommended: pack.id === recommended?.id,
  }));
}
