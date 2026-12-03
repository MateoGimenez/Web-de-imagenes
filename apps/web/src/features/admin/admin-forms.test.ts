import { describe, expect, it } from 'vitest';
import { buildAdjustment, buildPackage } from './admin-forms';

const KEY = '7f0c1f0e-4a0b-4c9e-9b51-6a3b1f1d2e3c';

describe('buildAdjustment', () => {
  it('"Quitar" manda la cantidad en negativo', () => {
    const result = buildAdjustment({
      direction: 'remove',
      amount: '1.000',
      note: 'Devolución manual',
      idempotencyKey: KEY,
    });
    expect(result).toEqual({
      ok: true,
      data: { amount: -1000, note: 'Devolución manual', idempotencyKey: KEY },
    });
  });

  it.each(['', '0', '1,5', '-3', 'diez'])('rechaza la cantidad "%s"', (amount) => {
    const result = buildAdjustment({
      direction: 'add',
      amount,
      note: 'Motivo',
      idempotencyKey: KEY,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.amount).toBeDefined();
  });

  it('el motivo es obligatorio', () => {
    const result = buildAdjustment({
      direction: 'add',
      amount: '5',
      note: ' ',
      idempotencyKey: KEY,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.note).toBeDefined();
  });

  it('respeta el tope por ajuste', () => {
    const result = buildAdjustment({
      direction: 'add',
      amount: '100001',
      note: 'Motivo',
      idempotencyKey: KEY,
    });
    expect(result.ok).toBe(false);
  });
});

describe('buildPackage', () => {
  const base = {
    name: 'Pack 100',
    coins: '100',
    price: '1.500,50',
    currency: 'ars',
    sortOrder: '',
    isActive: true,
  };

  it('convierte el precio a centavos enteros y la moneda a mayúsculas', () => {
    expect(buildPackage(base)).toEqual({
      ok: true,
      data: {
        name: 'Pack 100',
        coins: 100,
        priceCents: 150_050,
        currency: 'ARS',
        sortOrder: 0,
        isActive: true,
      },
    });
  });

  it('un precio mal escrito da error en el campo precio', () => {
    const result = buildPackage({ ...base, price: '15.00' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.price).toBeDefined();
  });

  it('precio 0 no se acepta', () => {
    const result = buildPackage({ ...base, price: '0' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.price).toBeDefined();
  });

  it('coins vacías o con decimales', () => {
    for (const coins of ['', '1,5']) {
      const result = buildPackage({ ...base, coins });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.coins).toBeDefined();
    }
  });
});
