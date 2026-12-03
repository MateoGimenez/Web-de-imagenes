import {
  coinPackageListSchema,
  coinPurchaseResponseSchema,
  createPurchaseResponseSchema,
  type SimulatePaymentInput,
  transactionPageSchema,
  unlockResponseSchema,
  walletResponseSchema,
} from '@app/shared';
import { apiRequest } from '../../lib/api-client';

export const walletApi = {
  wallet: () => apiRequest('/wallet', { schema: walletResponseSchema }),

  transactions: (cursor?: string) => {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return apiRequest(`/wallet/transactions${query}`, { schema: transactionPageSchema });
  },

  packages: () => apiRequest('/coin-packages', { schema: coinPackageListSchema }),

  /** Inicia una compra. Devuelve la URL de la pasarela a la que hay que ir a pagar. */
  startPurchase: (packageId: string) =>
    apiRequest('/wallet/purchases', {
      method: 'POST',
      body: { packageId },
      schema: createPurchaseResponseSchema,
    }),

  purchase: (id: string) =>
    apiRequest(`/wallet/purchases/${encodeURIComponent(id)}`, {
      schema: coinPurchaseResponseSchema,
    }),

  /** Solo con la pasarela de prueba. */
  simulatePayment: (id: string, input: SimulatePaymentInput) =>
    apiRequest(`/wallet/purchases/${encodeURIComponent(id)}/simulate`, {
      method: 'POST',
      body: input,
      schema: coinPurchaseResponseSchema,
    }),

  unlock: (imageId: string) =>
    apiRequest(`/images/${encodeURIComponent(imageId)}/unlock`, {
      method: 'POST',
      schema: unlockResponseSchema,
    }),
};
