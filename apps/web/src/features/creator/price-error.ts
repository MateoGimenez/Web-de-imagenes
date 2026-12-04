import { ApiError } from '../../lib/api-client';

/** La API rechazó una foto de pago sin precio propio en un evento sin precio. */
export function isPriceRequired(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'PRICE_REQUIRED';
}
