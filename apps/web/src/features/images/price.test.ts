import { describe, expect, it } from 'vitest';
import { accessLabel, canOpenOriginal, priceLabel } from './price';

// Intl usa un espacio duro entre el signo y el número.
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('priceLabel', () => {
  it('muestra Gratis o el precio en pesos', () => {
    expect(priceLabel({ isPaid: false, priceCents: null })).toBe('Gratis');
    expect(plain(priceLabel({ isPaid: true, priceCents: 200000 }))).toBe('$ 2.000');
    expect(plain(priceLabel({ isPaid: true, priceCents: 150050 }))).toBe('$ 1.500,50');
  });
});

describe('canOpenOriginal', () => {
  it('solo bloquea las imágenes de pago que todavía no compraste', () => {
    expect(canOpenOriginal({ access: 'free' })).toBe(true);
    expect(canOpenOriginal({ access: 'owner' })).toBe(true);
    expect(canOpenOriginal({ access: 'unlocked' })).toBe(true);
    expect(canOpenOriginal({ access: 'locked' })).toBe(false);
  });
});

describe('accessLabel', () => {
  it('describe el estado de la foto', () => {
    expect(accessLabel({ access: 'free', priceCents: null })).toBe('gratis');
    expect(plain(accessLabel({ access: 'locked', priceCents: 250000 }))).toBe('cuesta $ 2.500');
    expect(accessLabel({ access: 'unlocked', priceCents: 250000 })).toBe('ya es tuya');
    expect(accessLabel({ access: 'owner', priceCents: 250000 })).toBe('es tu foto');
  });
});
