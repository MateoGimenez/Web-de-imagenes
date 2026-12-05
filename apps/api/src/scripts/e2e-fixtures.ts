/**
 * Datos para las pruebas de punta a punta (Playwright). Solo desarrollo y CI: en producción
 * no corre. Lo usa e2e/support/fixtures.ts.
 *   admin <email>                          convierte la cuenta en ADMIN
 *   devolucion <email>                     la pasarela de prueba avisa la devolución total del
 *                                          último pedido pagado (webhook firmado)
 *   devolucion-parcial <email> <centavos>  la pasarela de prueba avisa una devolución parcial
 *                                          del último pedido pagado (webhook firmado)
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

/** El último pedido pagado con la pasarela de prueba y el servicio que procesa sus avisos. */
async function lastPaidOrder() {
  const config = buildAppConfig(env);
  const provider = createPaymentProvider(config.payments, config.appUrl);
  if (!isMockProvider(provider)) throw new Error('Necesita PAYMENT_PROVIDER=mock');
  const order = await prisma.order.findFirstOrThrow({
    where: { user: { email }, status: 'PAID', provider: 'mock', providerPaymentId: { not: null } },
    orderBy: { createdAt: 'desc' },
  });
  const payments = createPaymentsService({ prisma, provider, logger });
  return { paymentId: order.providerPaymentId ?? '', provider, payments };
}

/** Devolución total: el pedido pasa a REFUNDED y el comprador pierde esas fotos. */
async function fullRefund(): Promise<void> {
  const { paymentId, provider, payments } = await lastPaidOrder();
  const outcome = await payments.handleWebhook(
    provider.buildWebhook({
      id: `evt_${randomUUID()}`,
      type: 'payment.refunded',
      data: { paymentId },
    }),
  );
  if (outcome !== 'reversed') throw new Error(`Resultado inesperado: ${outcome}`);
}

async function partialRefund(refundedCents: number): Promise<void> {
  const { paymentId, provider, payments } = await lastPaidOrder();
  // El mismo camino que un aviso real: firma, verificación y reglas de devolución parcial.
  const outcome = await payments.handleWebhook(
    provider.buildWebhook({
      id: `evt_${randomUUID()}`,
      type: 'payment.partially_refunded',
      data: { paymentId, refundedCents },
    }),
  );
  if (outcome !== 'partial_refund_recorded') throw new Error(`Resultado inesperado: ${outcome}`);
}

try {
  if (command === 'admin') {
    await prisma.user.update({ where: { email }, data: { role: 'ADMIN' } });
  } else if (command === 'devolucion') {
    await fullRefund();
  } else if (command === 'devolucion-parcial') {
    await partialRefund(z.coerce.number().int().positive().parse(rawCents));
  } else {
    throw new Error(`Comando desconocido: ${String(command)}`);
  }
} finally {
  await prisma.$disconnect();
}
