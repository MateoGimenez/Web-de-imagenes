import { describe, expect, it } from 'vitest';
import { formatPrice, parsePriceInput } from './money';

const plain = (s: string) => s.replace(/\s/g, ' ');

describe('precios', () => {
  it('formatea pesos enteros sin centavos y con centavos cuando los hay', () => {
    expect(plain(formatPrice(200000))).toBe('$ 2.000');
    expect(plain(formatPrice(123456))).toBe('$ 1.234,56');
  });
  it('lee lo que escribe el fotógrafo', () => {
    expect(parsePriceInput('2000')).toBe(200000);
    expect(parsePriceInput('$ 2.500')).toBe(250000);
    expect(parsePriceInput('1.234,5')).toBe(123450);
    expect(parsePriceInput('0')).toBeNull();
    expect(parsePriceInput('abc')).toBeNull();
  });
});
