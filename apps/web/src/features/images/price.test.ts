import { describe, expect, it } from 'vitest';
import { accessLabel, canOpenOriginal, priceLabel } from './price';

describe('priceLabel', () => {
  it('muestra Gratis o la cantidad de coins', () => {
    expect(priceLabel({ isPaid: false, priceCoins: null })).toBe('Gratis');
    expect(priceLabel({ isPaid: true, priceCoins: 1 })).toBe('1 coin');
    expect(priceLabel({ isPaid: true, priceCoins: 2500 })).toBe('2.500 coins');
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

describe('accessLabel', () => {
  it('describe el estado de la foto', () => {
    expect(accessLabel({ access: 'free', priceCoins: null })).toBe('gratis');
    expect(accessLabel({ access: 'locked', priceCoins: 25 })).toBe('se desbloquea por 25 coins');
    expect(accessLabel({ access: 'unlocked', priceCoins: 25 })).toBe('ya es tuya');
    expect(accessLabel({ access: 'owner', priceCoins: 25 })).toBe('es tu foto');
  });
});
