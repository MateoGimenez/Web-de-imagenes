import { describe, expect, it } from 'vitest';
import { discountTiersSchema, quoteCart } from './pricing.js';

const tiers = [
  { minPhotos: 3, percent: 10 },
  { minPhotos: 5, percent: 20 },
];

describe('quoteCart', () => {
  it('sin descuento suma los precios y avisa el próximo escalón', () => {
    expect(quoteCart([200000, 200000], tiers)).toEqual({
      count: 2,
      subtotalCents: 400000,
      discountPercent: 0,
      discountCents: 0,
      totalCents: 400000,
      nextTier: { minPhotos: 3, percent: 10, missing: 1 },
    });
  });

  it('aplica el escalón más alto alcanzado', () => {
    const quote = quoteCart([200000, 200000, 200000, 200000, 200000], tiers);
    expect(quote).toMatchObject({ discountPercent: 20, discountCents: 200000, totalCents: 800000 });
    expect(quote.nextTier).toBeNull();
  });

  it('redondea el descuento hacia abajo a pesos enteros', () => {
    // 10 % de $1.234,56 = $123,456 → $123
    expect(quoteCart([41152, 41152, 41152], tiers).discountCents).toBe(12300);
  });

  it('carrito vacío', () => {
    expect(quoteCart([], tiers)).toMatchObject({ count: 0, totalCents: 0, discountCents: 0 });
  });
});

describe('discountTiersSchema', () => {
  it('acepta escalones crecientes y vacío', () => {
    expect(discountTiersSchema.safeParse(tiers).success).toBe(true);
    expect(discountTiersSchema.safeParse([]).success).toBe(true);
  });
  it('rechaza escalones que no crecen', () => {
    expect(
      discountTiersSchema.safeParse([
        { minPhotos: 5, percent: 10 },
        { minPhotos: 3, percent: 20 },
      ]).success,
    ).toBe(false);
  });
});
