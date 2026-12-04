import { describe, expect, it } from 'vitest';
import { splitTotal } from './payments.service.js';

describe('splitTotal', () => {
  it('sin descuento, cada foto paga su precio', () => {
    expect(splitTotal([1000, 2000], 3000)).toEqual([1000, 2000]);
  });

  it('reparte el descuento en proporción y la suma da exacto el total', () => {
    const shares = splitTotal([100000, 100000, 100000], 270000);
    expect(shares).toEqual([90000, 90000, 90000]);
    const odd = splitTotal([333, 333, 334], 901);
    expect(odd.reduce((a, b) => a + b, 0)).toBe(901);
    expect(Math.max(...odd) - Math.min(...odd)).toBeLessThanOrEqual(2);
  });
});
