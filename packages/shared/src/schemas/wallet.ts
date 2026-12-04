import { z } from 'zod';
import { safeUrlSchema } from './urls.js';
import { COIN_PURCHASE_STATUSES, COIN_TRANSACTION_TYPES } from '../constants.js';
import { coinAmountSchema } from './coins.js';

// ---------------- Billetera ----------------

export const walletSchema = z.object({ balanceCoins: coinAmountSchema });
export type Wallet = z.infer<typeof walletSchema>;
export const walletResponseSchema = z.object({ wallet: walletSchema });
export type WalletResponse = z.infer<typeof walletResponseSchema>;

/** Movimiento del libro contable. `amount` positivo = entra; negativo = sale. */
export const coinTransactionSchema = z.object({
  id: z.uuid(),
  type: z.enum(COIN_TRANSACTION_TYPES),
  amount: z.number().int(),
  balanceAfter: coinAmountSchema,
  createdAt: z.iso.datetime(),
  image: z.object({ id: z.uuid(), title: z.string() }).nullable(),
});
export type CoinTransaction = z.infer<typeof coinTransactionSchema>;

export const transactionPageSchema = z.object({
  items: z.array(coinTransactionSchema),
  nextCursor: z.string().nullable(),
});
export type TransactionPage = z.infer<typeof transactionPageSchema>;

export const transactionListQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type TransactionListQuery = z.infer<typeof transactionListQuerySchema>;

// ---------------- Compra de coins ----------------

/** Paquete de coins a la venta. El precio va en centavos (entero), nunca float. */
export const coinPackageSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  coins: z.number().int().positive(),
  priceCents: z.number().int().positive(),
  currency: z.string().length(3),
});
export type CoinPackage = z.infer<typeof coinPackageSchema>;
export const coinPackageListSchema = z.object({ items: z.array(coinPackageSchema) });

export const createPurchaseInputSchema = z.object({ packageId: z.uuid() }).strict();
export type CreatePurchaseInput = z.infer<typeof createPurchaseInputSchema>;

export const coinPurchaseSchema = z.object({
  id: z.uuid(),
  status: z.enum(COIN_PURCHASE_STATUSES),
  coins: z.number().int().positive(),
  priceCents: z.number().int().positive(),
  currency: z.string().length(3),
  createdAt: z.iso.datetime(),
  paidAt: z.iso.datetime().nullable(),
});
export type CoinPurchase = z.infer<typeof coinPurchaseSchema>;
export const coinPurchaseResponseSchema = z.object({ purchase: coinPurchaseSchema });

/** Respuesta al iniciar una compra: hay que mandar al usuario a `checkoutUrl` (la pasarela). */
export const createPurchaseResponseSchema = z.object({
  purchase: coinPurchaseSchema,
  checkoutUrl: safeUrlSchema,
});
export type CreatePurchaseResponse = z.infer<typeof createPurchaseResponseSchema>;

/** Solo con la pasarela de prueba (mock): qué responde el "pago". */
export const simulatePaymentInputSchema = z
  .object({ outcome: z.enum(['approved', 'rejected']) })
  .strict();
export type SimulatePaymentInput = z.infer<typeof simulatePaymentInputSchema>;

// ---------------- Desbloqueo ----------------

export const unlockResponseSchema = z.object({
  imageId: z.uuid(),
  /** Coins cobradas (0 si ya estaba desbloqueada). */
  chargedCoins: coinAmountSchema,
  /** Saldo después del desbloqueo. */
  balanceCoins: coinAmountSchema,
  /** true si ya la había desbloqueado antes: no se cobró de nuevo. */
  alreadyUnlocked: z.boolean(),
});
export type UnlockResponse = z.infer<typeof unlockResponseSchema>;

/** Máximo de fotos por carrito (un solo cobro). */
export const MAX_CART_PHOTOS = 50;

/** Carrito: desbloquear varias fotos en un solo cobro (todas o ninguna). */
export const unlockBatchInputSchema = z.object({
  imageIds: z.array(z.uuid()).min(1).max(MAX_CART_PHOTOS),
});
export type UnlockBatchInput = z.infer<typeof unlockBatchInputSchema>;

export const unlockBatchResponseSchema = z.object({
  /** Fotos que se cobraron en este pedido. */
  unlocked: z.array(z.uuid()),
  /** Fotos que ya tenías: no se cobraron. */
  alreadyUnlocked: z.array(z.uuid()),
  /** Fotos que no se pudieron desbloquear (gratis, propias o retiradas): no se cobraron. */
  skipped: z.array(z.uuid()),
  /** Total cobrado. */
  chargedCoins: coinAmountSchema,
  /** Saldo después del cobro. */
  balanceCoins: coinAmountSchema,
});
export type UnlockBatchResponse = z.infer<typeof unlockBatchResponseSchema>;
