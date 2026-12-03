import { describe, expect, it } from 'vitest';
import { formatCoins, formatMoney, formatMovement, transactionLabel } from './format';

// Intl usa espacios especiales (NBSP); los normalizamos para comparar.
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('formato de billetera', () => {
  it('convierte centavos enteros a moneda', () => {
    expect(plain(formatMoney(150000, 'ARS'))).toBe('$ 1.500,00');
    expect(plain(formatMoney(999, 'USD'))).toBe('US$ 9,99');
  });

  it('pluraliza coins y separa miles', () => {
    expect(formatCoins(1)).toBe('1 coin');
    expect(formatCoins(2500)).toBe('2.500 coins');
    expect(formatMovement(100)).toBe('+100 coins');
    expect(formatMovement(-1)).toBe('−1 coin');
  });

  it('describe los movimientos', () => {
    expect(transactionLabel({ type: 'PURCHASE', image: null })).toBe('Compra de coins');
    expect(transactionLabel({ type: 'UNLOCK_SPEND', image: { id: 'x', title: 'Atardecer' } })).toBe(
      'Desbloqueo: Atardecer',
    );
  });
});
