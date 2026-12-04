import {
  createOrderResponseSchema,
  orderPageSchema,
  orderResponseSchema,
  type SimulatePaymentInput,
} from '@app/shared';
import { apiRequest } from '../../lib/api-client';

export const ordersApi = {
  /** Crea el pedido con las fotos del carrito y devuelve a dónde ir a pagar. */
  create: (imageIds: readonly string[]) =>
    apiRequest('/orders', {
      method: 'POST',
      body: { imageIds },
      schema: createOrderResponseSchema,
    }),

  order: (id: string) =>
    apiRequest(`/orders/${encodeURIComponent(id)}`, { schema: orderResponseSchema }),

  list: (cursor?: string) => {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return apiRequest(`/orders${query}`, { schema: orderPageSchema });
  },

  /** Solo con la pasarela de prueba (PAYMENT_PROVIDER=mock). */
  simulate: (id: string, input: SimulatePaymentInput) =>
    apiRequest(`/orders/${encodeURIComponent(id)}/simulate`, {
      method: 'POST',
      body: input,
      schema: orderResponseSchema,
    }),
};
