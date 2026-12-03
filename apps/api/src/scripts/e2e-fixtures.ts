/**
 * Datos para las pruebas de punta a punta (Playwright). Solo desarrollo y CI: en producción
 * no corre. Lo usa e2e/support/fixtures.ts.
 *   admin <email>                          convierte la cuenta en ADMIN
 *   devolucion-parcial <email> <centavos>  la pasarela de prueba avisa una devolución parcial
 *                                          de la última compra acreditada (webhook firmado)
 */
import { randomUUID } from 'node:crypto';
import { emailSchema } from '@app/shared';
import { z } from 'zod';
import { buildAppConfig } from '../config/app-config.js';
import { loadEnv } from '../config/env.js';
import { createLogger } from '../lib/logger.js';
import { createPrismaClient } from '../lib/prisma.js';
import { createPaymentProvider } from '../modules/payments/index.js';
import { createPaymentsService, isMockProvider } from '../modules/payments/payments.service.js';

const env = loadEnv();
if (env.NODE_ENV === 'production')
  throw new Error('Los datos de prueba no se cargan en producción');

const [command, rawEmail, rawCents] = process.argv.slice(2);
const email = emailSchema.parse(rawEmail);
const prisma = createPrismaClient(env.DATABASE_URL);
const logger = createLogger(env);

async function partialRefund(refundedCents: number): Promise<void> {
  const config = buildAppConfig(env);
  const provider = createPaymentProvider(config.payments, config.appUrl);
  if (!isMockProvider(provider)) throw new Error('Necesita PAYMENT_PROVIDER=mock');
  const purchase = await prisma.coinPurchase.findFirstOrThrow({
    where: { user: { email }, status: 'PAID', provider: 'mock', providerPaymentId: { not: null } },
    orderBy: { createdAt: 'desc' },
  });
  const payments = createPaymentsService({ prisma, provider, logger, appUrl: config.appUrl });
  // El mismo camino que un aviso real: firma, verificación y reglas de devolución parcial.
  const outcome = await payments.handleWebhook(
    provider.buildWebhook({
      id: `evt_${randomUUID()}`,
      type: 'payment.partially_refunded',
      data: { paymentId: purchase.providerPaymentId ?? '', refundedCents },
    }),
  );
  if (outcome !== 'partial_refund_recorded') throw new Error(`Resultado inesperado: ${outcome}`);
}

try {
  if (command === 'admin') {
    await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
  } else if (command === 'devolucion-parcial') {
    await partialRefund(z.coerce.number().int().positive().parse(rawCents));
  } else {
    throw new Error(`Comando desconocido: ${String(command)}`);
  }
} finally {
  await prisma.$disconnect();
}
