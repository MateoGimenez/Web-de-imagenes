import {
  type CheckoutRequest,
  type CheckoutSession,
  InvalidWebhookError,
  type PaymentProvider,
} from './payment-provider.js';

export const TRANSFER_PROVIDER = 'transfer';

/**
 * Cobro por transferencia bancaria. No hay pasarela ni webhooks:
 * - El "checkout" es una página de la web (/pagos/transferencia/:id) con los datos bancarios,
 *   el monto exacto y el código de la compra para poner en el concepto.
 * - La compra queda PENDING hasta que un admin (el fotógrafo) ve la plata en su cuenta y la
 *   aprueba en el panel: ahí se acreditan las coins con el mismo camino que un pago con tarjeta.
 */
export function createTransferProvider({ appUrl }: { appUrl: string }): PaymentProvider {
  return {
    name: TRANSFER_PROVIDER,
    createCheckout(request: CheckoutRequest): Promise<CheckoutSession> {
      return Promise.resolve({
        checkoutUrl: `${appUrl}/pagos/transferencia/${request.purchaseId}`,
      });
    },
    parseWebhook(): Promise<never> {
      return Promise.reject(new InvalidWebhookError('La transferencia no recibe webhooks'));
    },
  };
}

/** Id de "pago" con el que se aprueba una transferencia (único por compra). */
export const transferPaymentId = (purchaseId: string) => `transfer:${purchaseId}`;
