import {
  type AdjustmentInput,
  adjustmentInputSchema,
  type PackageInput,
  packageInputSchema,
} from '@app/shared';
import { type FieldErrors, parseValues } from '../../lib/forms';
import { parseMoneyToCents } from './money';

type Result<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

export type AdjustmentDirection = 'add' | 'remove';

/** Número entero escrito en un campo ("1.000" o "1000"). Si no es entero, NaN (lo rechaza Zod). */
function integerFromText(text: string): number {
  const clean = text.trim().replaceAll('.', '');
  return /^\d+$/.test(clean) ? Number(clean) : Number.NaN;
}

/** Arma el ajuste de coins: el signo sale de "Sumar / Quitar", la cantidad siempre positiva. */
export function buildAdjustment(fields: {
  direction: AdjustmentDirection;
  amount: string;
  note: string;
  idempotencyKey: string;
}): Result<AdjustmentInput> {
  const amount = integerFromText(fields.amount);
  if (Number.isNaN(amount)) {
    return { ok: false, errors: { amount: 'Escribí una cantidad entera de coins' } };
  }
  return parseValues(adjustmentInputSchema, {
    amount: fields.direction === 'add' ? amount : -amount,
    note: fields.note,
    idempotencyKey: fields.idempotencyKey,
  });
}

/** Arma un paquete: el precio se escribe en pesos ("1.500,50") y viaja en centavos enteros. */
export function buildPackage(fields: {
  name: string;
  coins: string;
  price: string;
  currency: string;
  sortOrder: string;
  isActive: boolean;
}): Result<PackageInput> {
  const priceCents = parseMoneyToCents(fields.price);
  const errors: FieldErrors = {};
  if (priceCents === null) errors.price = 'Escribí el precio, p. ej. 1500 o 1.500,50';

  const parsed = parseValues(packageInputSchema, {
    name: fields.name,
    coins: integerFromText(fields.coins),
    priceCents: priceCents ?? 0,
    currency: fields.currency,
    sortOrder: integerFromText(fields.sortOrder || '0'),
    isActive: fields.isActive,
  });
  if (!parsed.ok) {
    const { priceCents: priceError, coins: coinsError, ...rest } = parsed.errors;
    Object.assign(errors, rest);
    errors.price ??= priceError;
    if (coinsError) {
      errors.coins = fields.coins.trim() === '' ? 'Poné la cantidad de coins' : coinsError;
    }
  }
  return Object.keys(errors).length > 0 || !parsed.ok ? { ok: false, errors } : parsed;
}
