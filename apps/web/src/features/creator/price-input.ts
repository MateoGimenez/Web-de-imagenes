/** 200000 → "2000" · 250050 → "2500,50": centavos a un texto editable en un campo de precio. */
export function centsToPriceInput(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const fraction = String(cents % 100).padStart(2, '0');
  return fraction === '00' ? String(whole) : `${String(whole)},${fraction}`;
}
