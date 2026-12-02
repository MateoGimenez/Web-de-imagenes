import { describe, expect, it } from 'vitest';
import { canOpenOriginal, priceLabel } from './price';

describe('priceLabel', () => {
  it('muestra Gratis o la cantidad de coins', () => {
    expect(priceLabel({ isPaid: false, priceCoins: null })).toBe('Gratis');
    expect(priceLabel({ isPaid: true, priceCoins: 1 })).toBe('1 coin');
    expect(priceLabel({ isPaid: true, priceCoins: 25 })).toBe('25 coins');
  });
});

describe('canOpenOriginal', () => {
  it('solo bloquea las imágenes de pago no desbloqueadas', () => {
    expect(canOpenOriginal({ access: 'free' })).toBe(true);
    expect(canOpenOriginal({ access: 'owner' })).toBe(true);
    expect(canOpenOriginal({ access: 'unlocked' })).toBe(true);
    expect(canOpenOriginal({ access: 'locked' })).toBe(false);
  });
});
