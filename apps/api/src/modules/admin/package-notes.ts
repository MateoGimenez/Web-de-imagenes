import type { PackageInput, UpdatePackageInput } from '@app/shared';

/** "4500,00 ARS" a partir de centavos enteros (sin pasar por decimales). */
function money(priceCents: number, currency: string): string {
  const cents = String(priceCents % 100).padStart(2, '0');
  return `${String(Math.trunc(priceCents / 100))},${cents} ${currency}`;
}

function describeValue(field: keyof PackageInput, pack: PackageInput): string {
  switch (field) {
    case 'priceCents':
      return money(pack.priceCents, pack.currency);
    case 'isActive':
      return pack.isActive ? 'a la venta' : 'pausado';
    case 'name':
      return `“${pack.name}”`;
    default:
      return String(pack[field]);
  }
}

const FIELD_LABELS: Record<keyof PackageInput, string> = {
  name: 'nombre',
  coins: 'coins',
  priceCents: 'precio',
  currency: 'moneda',
  isActive: 'estado',
  sortOrder: 'orden',
};

/** Texto de un paquete nuevo para el registro de acciones. */
export function describePackage(pack: PackageInput): string {
  return `${pack.name}: ${String(pack.coins)} coins por ${money(pack.priceCents, pack.currency)}${pack.isActive ? '' : ' (pausado)'}`;
}

/** "precio: 4500,00 ARS → 4600,50 ARS; estado: a la venta → pausado". Solo lo que cambió. */
export function describePackageChanges(before: PackageInput, input: UpdatePackageInput): string {
  const after: PackageInput = {
    ...before,
    ...Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)),
  };
  const changes = (Object.keys(FIELD_LABELS) as (keyof PackageInput)[])
    .filter((field) => before[field] !== after[field])
    // Si cambia la moneda, el precio se muestra con la moneda de cada lado.
    .map(
      (field) =>
        `${FIELD_LABELS[field]}: ${describeValue(field, before)} → ${describeValue(field, after)}`,
    );
  return changes.length > 0 ? changes.join('; ') : 'Sin cambios';
}
