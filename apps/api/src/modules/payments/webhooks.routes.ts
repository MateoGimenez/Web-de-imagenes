import express, { Router } from 'express';
import type { Logger } from '../../lib/logger.js';
import { InvalidWebhookError } from './payment-provider.js';
import type { PaymentsService } from './payments.service.js';

export interface WebhooksRoutesDeps {
  payments: PaymentsService;
  logger: Logger;
}

/**
 * Webhooks de la pasarela: POST /api/webhooks/payments/<pasarela>.
 * No usan sesión ni CSRF: se autentican verificando la firma sobre el cuerpo CRUDO
 * (por eso este router se monta antes de express.json()).
 */
export function webhooksRouter({ payments, logger }: WebhooksRoutesDeps): Router {
  const router = Router();

  router.post(
    `/payments/${payments.providerName}`,
    express.raw({ type: () => true, limit: '64kb' }),
    async (req, res) => {
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      try {
        const outcome = await payments.handleWebhook({ rawBody, headers: req.headers });
        res.json({ received: true, outcome });
      } catch (error) {
        if (!(error instanceof InvalidWebhookError)) throw error;
        logger.warn({ reason: error.message, ip: req.ip }, 'Webhook de pago rechazado');
        res.status(400).json({ error: { code: 'INVALID_WEBHOOK', message: 'Webhook inválido' } });
      }
    },
  );

  return router;
}
