import { describe, expect, it } from 'vitest';
import { hasWholeUnitsOnly, isValidPriceForCurrency } from './currency.js';
import { packageInputSchema, updatePackageInputSchema } from './schemas/admin.js';

const pack = { name: 'Básico', coins: 100, isActive: true, sortOrder: 0 };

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

  it('el paquete se rechaza si el precio no se puede cobrar en su moneda', () => {
    expect(
      packageInputSchema.safeParse({ ...pack, priceCents: 150_000, currency: 'jpy' }).success,
    ).toBe(true);
    const bad = packageInputSchema.safeParse({ ...pack, priceCents: 150_050, currency: 'CLP' });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.path).toEqual(['priceCents']);
    expect(bad.error?.issues[0]?.message).toMatch(/CLP no hay centavos/);
  });

  it('al editar, se revisa si vienen precio y moneda juntos', () => {
    expect(updatePackageInputSchema.safeParse({ priceCents: 99, currency: 'JPY' }).success).toBe(
      false,
    );
    // Solo uno de los dos: lo revisa la API con el valor guardado.
    expect(updatePackageInputSchema.safeParse({ priceCents: 99 }).success).toBe(true);
  });
});
