import type { PaymentsConfig } from '../../config/app-config.js';
import { createMercadoPagoProvider } from './mercadopago-provider.js';
import { createMockProvider } from './mock-provider.js';
import type { PaymentProvider } from './payment-provider.js';
import type { FetchFn } from './provider-http.js';
import { createStripeProvider } from './stripe-provider.js';
import { createTransferProvider } from './transfer-provider.js';

/** Ruta del webhook de cada pasarela (la usa también Mercado Pago como notification_url). */
export const webhookPath = (provider: string) => `/api/webhooks/payments/${provider}`;

/** Elige la pasarela según la configuración (PAYMENT_PROVIDER). */
export function createPaymentProvider(
  config: PaymentsConfig,
  appUrl: string,
  fetchFn?: FetchFn,
): PaymentProvider {
  const http = fetchFn ? { fetch: fetchFn } : {};
  switch (config.provider) {
    case 'mock':
      return createMockProvider({
        secret: config.webhookSecret,
        appUrl,
        toleranceSeconds: config.webhookToleranceSeconds,
      });
    case 'stripe':
      return createStripeProvider({
        secretKey: config.secretKey,
        webhookSecret: config.webhookSecret,
        toleranceSeconds: config.webhookToleranceSeconds,
        ...http,
      });
    case 'mercadopago':
      return createMercadoPagoProvider({
        accessToken: config.accessToken,
        webhookSecret: config.webhookSecret,
        notificationUrl: `${config.webhookBaseUrl}${webhookPath('mercadopago')}`,
        ...http,
      });
    case 'transfer':
      return createTransferProvider({ appUrl });
  }
}
