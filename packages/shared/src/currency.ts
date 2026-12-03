/**
 * Monedas.
 *
 * Todos los precios se guardan en "centavos" enteros (1/100 de la unidad), sea cual sea la
 * moneda. En las monedas SIN centavos (yen, peso chileno…) no existe 1/100: el precio tiene
 * que ser un número entero de la moneda, o sea, un múltiplo de 100 en centavos.
 */

/** Monedas sin centavos (ISO 4217 con 0 decimales) que aceptan las pasarelas. */
export const WHOLE_UNIT_CURRENCIES: ReadonlySet<string> = new Set([
  'BIF',
  'CLP',
  'DJF',
  'GNF',
  'ISK',
  'JPY',
  'KMF',
  'KRW',
  'MGA',
  'PYG',
  'RWF',
  'UGX',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
]);

export function hasWholeUnitsOnly(currency: string): boolean {
  return WHOLE_UNIT_CURRENCIES.has(currency.toUpperCase());
}

/** ¿Este precio (en centavos) se puede cobrar en esta moneda? */
export function isValidPriceForCurrency(priceCents: number, currency: string): boolean {
  return (
    Number.isSafeInteger(priceCents) && (!hasWholeUnitsOnly(currency) || priceCents % 100 === 0)
  );
}

export function wholeUnitsMessage(currency: string): string {
  return `En ${currency.toUpperCase()} no hay centavos: el precio tiene que ser un número entero`;
}
