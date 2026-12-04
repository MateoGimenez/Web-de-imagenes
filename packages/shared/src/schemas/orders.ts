import { z } from 'zod';
import { ORDER_STATUSES } from '../constants.js';
import { safeUrlSchema } from './urls.js';

/** Máximo de fotos por pedido (un solo pago). */
export const MAX_CART_PHOTOS = 50;

/** POST /api/orders: el carrito. La API recalcula precios y descuentos (nunca confía en la web). */
export const createOrderInputSchema = z
  .object({ imageIds: z.array(z.uuid()).min(1).max(MAX_CART_PHOTOS) })
  .strict();
export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;

export const orderItemSchema = z.object({
  imageId: z.uuid(),
  title: z.string(),
  /** Miniatura con marca de agua (o limpia si ya es tuya). null si la foto ya no existe. */
  thumbUrl: safeUrlSchema.nullable(),
  /** Precio cobrado por esta foto (congelado al crear el pedido). */
  priceCents: z.number().int().nonnegative(),
  albumSlug: z.string().nullable(),
});
export type OrderItem = z.infer<typeof orderItemSchema>;

/** Un pedido: las fotos que se pagan juntas en un solo cobro de Mercado Pago. */
export const orderSchema = z.object({
  id: z.uuid(),
  status: z.enum(ORDER_STATUSES),
  items: z.array(orderItemSchema),
  subtotalCents: z.number().int().nonnegative(),
  discountPercent: z.number().int().min(0).max(100),
  discountCents: z.number().int().nonnegative(),
  totalCents: z.number().int().nonnegative(),
  currency: z.string().length(3),
  createdAt: z.iso.datetime(),
  paidAt: z.iso.datetime().nullable(),
});
export type Order = z.infer<typeof orderSchema>;
export const orderResponseSchema = z.object({ order: orderSchema });

/**
 * Respuesta al crear el pedido: hay que mandar al usuario a `checkoutUrl` (Mercado Pago, o la
 * pasarela de prueba en desarrollo). Las fotos que ya eran suyas, gratis o retiradas no se cobran
 * y vienen en `skipped`. Si no queda nada para cobrar responde 409 NOTHING_TO_PAY.
 */
export const createOrderResponseSchema = z.object({
  order: orderSchema,
  checkoutUrl: safeUrlSchema,
  skipped: z.array(z.uuid()),
});
export type CreateOrderResponse = z.infer<typeof createOrderResponseSchema>;

/** GET /api/orders: historial de compras del usuario (más nuevo primero). */
export const orderListQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;
export const orderPageSchema = z.object({
  items: z.array(orderSchema),
  nextCursor: z.string().nullable(),
});
export type OrderPage = z.infer<typeof orderPageSchema>;

/** Solo con la pasarela de prueba (mock): qué responde el "pago". */
export const simulatePaymentInputSchema = z
  .object({ outcome: z.enum(['approved', 'rejected']) })
  .strict();
export type SimulatePaymentInput = z.infer<typeof simulatePaymentInputSchema>;
