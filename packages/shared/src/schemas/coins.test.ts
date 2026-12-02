import { describe, expect, it } from 'vitest';
import { coinAmountSchema, priceCoinsSchema } from './coins.js';

describe('coinAmountSchema', () => {
  it('acepta enteros no negativos', () => {
    expect(coinAmountSchema.parse(0)).toBe(0);
    expect(coinAmountSchema.parse(150)).toBe(150);
  });

  it('rechaza decimales, negativos y valores no numéricos', () => {
    expect(coinAmountSchema.safeParse(1.5).success).toBe(false);
    expect(coinAmountSchema.safeParse(-1).success).toBe(false);
    expect(coinAmountSchema.safeParse('10').success).toBe(false);
    expect(coinAmountSchema.safeParse(Number.MAX_SAFE_INTEGER + 1).success).toBe(false);
  });
});

describe('priceCoinsSchema', () => {
  it('exige un precio de al menos 1 coin', () => {
    expect(priceCoinsSchema.safeParse(0).success).toBe(false);
    expect(priceCoinsSchema.parse(1)).toBe(1);
  });
});
