import { describe, expect, it } from 'vitest';
import { splitUnlockPrice } from './fee.js';

describe('splitUnlockPrice', () => {
  it('reparte el precio entre plataforma y creador sin perder coins', () => {
    expect(splitUnlockPrice(100, 20)).toEqual({ priceCoins: 100, feeCoins: 20, creatorCoins: 80 });
  });

  it('redondea la comisión hacia abajo (la fracción queda para el creador)', () => {
    expect(splitUnlockPrice(7, 20)).toEqual({ priceCoins: 7, feeCoins: 1, creatorCoins: 6 });
    expect(splitUnlockPrice(1, 20)).toEqual({ priceCoins: 1, feeCoins: 0, creatorCoins: 1 });
  });

  it('acepta 0 % y 100 %', () => {
    expect(splitUnlockPrice(50, 0).feeCoins).toBe(0);
    expect(splitUnlockPrice(50, 100)).toEqual({ priceCoins: 50, feeCoins: 50, creatorCoins: 0 });
  });

  it('comisión + creador siempre suman el precio', () => {
    for (let price = 1; price <= 300; price++) {
      for (const percent of [0, 1, 7, 15, 20, 33, 50, 99, 100]) {
        const { feeCoins, creatorCoins } = splitUnlockPrice(price, percent);
        expect(feeCoins + creatorCoins).toBe(price);
        expect(Number.isInteger(feeCoins) && feeCoins >= 0).toBe(true);
      }
    }
  });

  it('rechaza precios o comisiones que no son enteros válidos', () => {
    expect(() => splitUnlockPrice(0, 20)).toThrow(RangeError);
    expect(() => splitUnlockPrice(10.5, 20)).toThrow(RangeError);
    expect(() => splitUnlockPrice(10, 12.5)).toThrow(RangeError);
    expect(() => splitUnlockPrice(10, 101)).toThrow(RangeError);
    expect(() => splitUnlockPrice(10, -1)).toThrow(RangeError);
  });
});
