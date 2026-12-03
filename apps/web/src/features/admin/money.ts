/**
 * Conversión entre lo que escribe el admin ("1.500,50") y centavos enteros (150050).
 * Nunca se usa aritmética de punto flotante: se separan pesos y centavos como texto.
 */

const MONEY_PATTERN = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

/**
 * "1500" → 150000 · "1.500,5" → 150050 · "1500,50" → 150050.
 * Devuelve null si el texto no es un monto válido (formato argentino: coma decimal).
 */
export function parseMoneyToCents(text: string): number | null {
  const match = MONEY_PATTERN.exec(text.trim());
  if (!match) return null;
  const [, whole = '', fraction = ''] = match;
  const units = Number(whole.replaceAll('.', ''));
  const cents = Number(fraction.padEnd(2, '0'));
  const total = units * 100 + cents;
  return Number.isSafeInteger(total) ? total : null;
}

/** 150050 → "1500,50" (para mostrar en un campo editable, sin separador de miles). */
export function centsToMoneyInput(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const fraction = String(cents % 100).padStart(2, '0');
  return fraction === '00' ? String(whole) : `${String(whole)},${fraction}`;
}
