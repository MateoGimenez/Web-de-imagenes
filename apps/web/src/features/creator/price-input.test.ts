import { describe, expect, it } from 'vitest';
import { parsePriceInput } from '../../lib/money';
import { centsToPriceInput } from './price-input';

describe('centsToPriceInput', () => {
  it('sin decimales cuando son pesos enteros', () => {
    expect(centsToPriceInput(200_000)).toBe('2000');
    expect(centsToPriceInput(250_005)).toBe('2500,05');
  });

  it('ida y vuelta con parsePriceInput', () => {
    for (const cents of [1, 99, 100, 150_050, 1_234_567_801]) {
      expect(parsePriceInput(centsToPriceInput(cents))).toBe(cents);
    }
  });
});
