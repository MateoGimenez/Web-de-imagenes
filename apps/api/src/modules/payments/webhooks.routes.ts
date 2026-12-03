import express, { Router } from 'express';
import type { Logger } from '../../lib/logger.js';
import type { RateLimiters } from '../../middlewares/rate-limit.js';
import { InvalidWebhookError, PaymentProviderError } from './payment-provider.js';
import type { PaymentsService } from './payments.service.js';

export interface WebhooksRoutesDeps {
  payments: PaymentsService;
  logger: Logger;
  limits: RateLimiters;
}

/**
 * Webhooks de la pasarela: POST /api/webhooks/payments/<pasarela>.
 * No usan sesión ni CSRF: se autentican verificando la firma sobre el cuerpo CRUDO
 * (por eso este router se monta antes de express.json()).
 * Solo cuentan para el rate limit los avisos rechazados: una IP que manda firmas falsas
 * queda frenada, pero los avisos válidos de la pasarela nunca.
 */
export function webhooksRouter({ payments, logger, limits }: WebhooksRoutesDeps): Router {
  const router = Router();

  router.post(
    // Montado en /api/webhooks: la ruta completa es webhookPath(proveedor).
    `/payments/${payments.providerName}`,
    limits.byIp('webhookFailuresPerIp', true),
    express.raw({ type: () => true, limit: '64kb' }),
    async (req, res) => {
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      try {
        const outcome = await payments.handleWebhook({
          rawBody,
          headers: req.headers,
          query: req.query,
        });
        res.json({ received: true, outcome });
      } catch (error) {
        if (error instanceof InvalidWebhookError) {
          logger.warn({ reason: error.message, ip: req.ip }, 'Webhook de pago rechazado');
          res.status(400).json({ error: { code: 'INVALID_WEBHOOK', message: 'Webhook inválido' } });
          return;
        }
        if (error instanceof PaymentProviderError) {
          // No pudimos consultar el pago: 503 para que la pasarela vuelva a avisar más tarde.
          logger.error({ err: error }, 'No se pudo procesar el webhook: la pasarela no respondió');
          res.status(503).json({ error: { code: 'PROVIDER_UNAVAILABLE', message: 'Reintentar' } });
          return;
        }
        throw error;
      }
    },
  );

  return router;
}
