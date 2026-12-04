import { describe, expect, it } from 'vitest';
import { hasWholeUnitsOnly, isValidPriceForCurrency } from './currency.js';

describe('monedas sin centavos', () => {
  it('reconoce las monedas sin centavos sin importar mayúsculas', () => {
    expect(hasWholeUnitsOnly('JPY')).toBe(true);
    expect(hasWholeUnitsOnly('clp')).toBe(true);
    expect(hasWholeUnitsOnly('ISK')).toBe(true);
    expect(hasWholeUnitsOnly('ARS')).toBe(false);
    expect(hasWholeUnitsOnly('HUF')).toBe(false);
  });

  it('en esas monedas el precio en centavos tiene que ser múltiplo de 100', () => {
    expect(isValidPriceForCurrency(150_000, 'JPY')).toBe(true); // ¥1.500
    expect(isValidPriceForCurrency(150_050, 'JPY')).toBe(false); // ¥1.500,50 no existe
    expect(isValidPriceForCurrency(150_050, 'ARS')).toBe(true);
  });
});
