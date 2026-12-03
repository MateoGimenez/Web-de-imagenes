import { describe, expect, it } from 'vitest';
import { describePackage, describePackageChanges } from './package-notes.js';

const pack = {
  name: 'Paquete mediano',
  coins: 500,
  priceCents: 450_000,
  currency: 'ARS',
  isActive: true,
  sortOrder: 2,
};

describe('notas de paquetes para el registro', () => {
  it('describe un paquete nuevo sin decimales flotantes', () => {
    expect(describePackage({ ...pack, priceCents: 460_005 })).toBe(
      'Paquete mediano: 500 coins por 4600,05 ARS',
    );
  });

  it('solo lista lo que cambió', () => {
    expect(describePackageChanges(pack, { ...pack, priceCents: 460_050, isActive: false })).toBe(
      'precio: 4500,00 ARS → 4600,50 ARS; estado: a la venta → pausado',
    );
  });

  it('sin cambios reales', () => {
    expect(describePackageChanges(pack, { coins: 500 })).toBe('Sin cambios');
  });
});
