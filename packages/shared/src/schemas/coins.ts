import { z } from 'zod';

/**
 * Cantidad de coins: siempre un entero seguro y no negativo.
 * Nunca usamos float para dinero.
 */
export const coinAmountSchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export type CoinAmount = z.infer<typeof coinAmountSchema>;

/**
 * Precio de una imagen de pago: entero positivo.
 * El rango máximo depende del cliente (PENDIENTE): se valida además contra la config de la API.
 */
export const priceCoinsSchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
export type PriceCoins = z.infer<typeof priceCoinsSchema>;
