/** Reparto de un desbloqueo entre la plataforma y el creador. Todo en coins enteras. */
export interface UnlockSplit {
  priceCoins: number;
  /** Lo que se queda la plataforma. */
  feeCoins: number;
  /** Lo que recibe el creador (precio - comisión). */
  creatorCoins: number;
}

/**
 * Calcula la comisión con aritmética entera, redondeando HACIA ABAJO:
 * ante una fracción de coin, la diferencia queda para el creador.
 * Ej.: precio 7 y 20 % → comisión 1 (no 1,4), creador 6.
 */
export function splitUnlockPrice(priceCoins: number, feePercent: number): UnlockSplit {
  if (!Number.isSafeInteger(priceCoins) || priceCoins <= 0) {
    throw new RangeError(`Precio inválido: ${String(priceCoins)}`);
  }
  if (!Number.isInteger(feePercent) || feePercent < 0 || feePercent > 100) {
    throw new RangeError(`Comisión inválida: ${String(feePercent)}`);
  }
  // price * percent entra holgado en un entero seguro (precio máx. de la config: 1.000.000).
  const feeCoins = Math.floor((priceCoins * feePercent) / 100);
  return { priceCoins, feeCoins, creatorCoins: priceCoins - feeCoins };
}
