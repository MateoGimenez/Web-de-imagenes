import type { PaymentsConfig } from '../../config/app-config.js';
import { createMockProvider } from './mock-provider.js';
import type { PaymentProvider } from './payment-provider.js';

/**
 * Elige la pasarela según la configuración. Hoy solo existe la de prueba;
 * en la etapa 5 se agrega Mercado Pago o Stripe (y acá un `switch` por `config.provider`).
 */
export function createPaymentProvider(config: PaymentsConfig, appUrl: string): PaymentProvider {
  return createMockProvider({
    secret: config.webhookSecret,
    appUrl,
    toleranceSeconds: config.webhookToleranceSeconds,
  });
}
