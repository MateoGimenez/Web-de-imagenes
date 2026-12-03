import type { CoinPackage } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { planUnlock, suggestPackages } from './unlock-plan';

const pack = (id: string, coins: number): CoinPackage => ({
  id,
  name: `${String(coins)} coins`,
  coins,
  priceCents: coins * 100,
  currency: 'ARS',
});

describe('planUnlock', () => {
  it('calcula el saldo que queda si alcanza', () => {
    expect(planUnlock(25, 40)).toEqual({ canAfford: true, remaining: 15, missing: 0 });
    expect(planUnlock(25, 25)).toEqual({ canAfford: true, remaining: 0, missing: 0 });
  });

  it('calcula cuánto falta si no alcanza', () => {
    expect(planUnlock(25, 10)).toEqual({ canAfford: false, remaining: 10, missing: 15 });
  });
});

describe('suggestPackages', () => {
  const packs = [pack('grande', 500), pack('chico', 100), pack('medio', 250)];

  it('ordena de menor a mayor y recomienda el más barato que alcanza', () => {
    const result = suggestPackages(packs, 150);
    expect(result.map((r) => r.pack.id)).toEqual(['chico', 'medio', 'grande']);
    expect(result.map((r) => r.covers)).toEqual([false, true, true]);
    expect(result.find((r) => r.recommended)?.pack.id).toBe('medio');
  });

  it('si ninguno alcanza, recomienda el más grande', () => {
    expect(suggestPackages(packs, 900).find((r) => r.recommended)?.pack.id).toBe('grande');
  });

  it('sin paquetes no recomienda nada', () => {
    expect(suggestPackages([], 10)).toEqual([]);
  });
});
