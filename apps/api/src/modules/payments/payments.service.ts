import type { OrderStatus } from '@app/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Logger } from '../../lib/logger.js';
import { isUniqueViolation, type Tx } from '../../lib/prisma.js';
import type { MockPaymentProvider } from './mock-provider.js';
import type { PaymentEvent, PaymentProvider, WebhookRequest } from './payment-provider.js';

export interface PaymentsServiceDeps {
  prisma: PrismaClient;
  provider: PaymentProvider;
  logger: Logger;
}

/** Qué pasó con un webhook. Siempre se responde 200 (salvo firma inválida) y se registra. */
export type WebhookOutcome =
  /** Pedido pagado: las fotos ya son del comprador. */
  | 'paid'
  | 'already_paid'
  /**
   * Pedido pagado, pero alguna foto no se entregó (ya era suya por otro pedido, o se borró):
   * hay que revisar si corresponde devolver esa parte.
   */
  | 'paid_with_gaps'
  | 'marked_failed'
  | 'ignored'
  | 'unknown_order'
  | 'provider_mismatch'
  | 'amount_mismatch'
  /** El pedido ya estaba pagado con OTRO pago: se cobró dos veces, hay que devolver uno. */
  | 'duplicate_payment'
  /** Ese id de pago ya pagó otro pedido. */
  | 'payment_id_reused'
  /** Devolución o contracargo: se le quitaron las fotos del pedido al comprador. */
  | 'reversed'
  | 'already_reversed'
  /** Devolución parcial anotada: las fotos no se tocan, el equipo decide. */
  | 'partial_refund_recorded'
  /** El mismo aviso ya se había anotado. */
  | 'already_recorded';

interface LockedOrder {
  id: string;
  userId: string;
  provider: string;
  status: OrderStatus;
  totalCents: number;
  currency: string;
  providerPaymentId: string | null;
  refundedCents: number;
}

const HEALTHY_OUTCOMES = new Set<WebhookOutcome>([
  'paid',
  'already_paid',
  'marked_failed',
  'ignored',
  'reversed',
  'already_reversed',
  'already_recorded',
]);

/** Bloquea el pedido: dos webhooks iguales al mismo tiempo se procesan de a uno. */
async function lockOrder(tx: Tx, orderId: string): Promise<LockedOrder | undefined> {
  const rows = await tx.$queryRaw<LockedOrder[]>`
    SELECT id,
           user_id             AS "userId",
           provider,
           status::text        AS status,
           total_cents         AS "totalCents",
           currency,
           provider_payment_id AS "providerPaymentId",
           refunded_cents      AS "refundedCents"
    FROM orders
    WHERE id = ${orderId}::uuid
    FOR UPDATE`;
  return rows[0];
}

/** Igual que lockOrder, pero buscando por el id del pago en la pasarela. */
async function lockOrderByPayment(
  tx: Tx,
  provider: string,
  providerPaymentId: string,
): Promise<LockedOrder | undefined> {
  const rows = await tx.$queryRaw<LockedOrder[]>`
    SELECT id,
           user_id             AS "userId",
           provider,
           status::text        AS status,
           total_cents         AS "totalCents",
           currency,
           provider_payment_id AS "providerPaymentId",
           refunded_cents      AS "refundedCents"
    FROM orders
    WHERE provider = ${provider} AND provider_payment_id = ${providerPaymentId}
    FOR UPDATE`;
  return rows[0];
}

/**
 * Reparte el total cobrado (con descuento) entre las fotos, proporcional a su precio, para
 * guardar cuánto se pagó por cada una. Los centavos que sobran del redondeo van a las primeras:
 * la suma da exactamente el total.
 */
export function splitTotal(prices: readonly number[], totalCents: number): number[] {
  const subtotal = prices.reduce((sum, price) => sum + price, 0);
  if (subtotal === 0) return prices.map(() => 0);
  const shares = prices.map((price) => Math.floor((price * totalCents) / subtotal));
  let rest = totalCents - shares.reduce((sum, share) => sum + share, 0);
  for (let i = 0; rest > 0; i = (i + 1) % shares.length, rest--) {
    shares[i] = (shares[i] ?? 0) + 1;
  }
  return shares;
}

export function isMockProvider(provider: PaymentProvider): provider is MockPaymentProvider {
  return provider.name === 'mock';
}

/**
 * Avisos de la pasarela. Es el ÚNICO camino por el que un pedido se paga (y el comprador recibe
 * sus fotos): solo con un webhook con firma verificada, nunca porque lo diga la web.
 */
export function createPaymentsService({ prisma, provider, logger }: PaymentsServiceDeps) {
  type Approved = Extract<PaymentEvent, { kind: 'approved' }>;
  type Reversed = Extract<PaymentEvent, { kind: 'reversed' }>;
  type PartialRefund = Extract<PaymentEvent, { kind: 'partially_refunded' }>;

  /** Marca el pedido como pagado y entrega las fotos. Idempotente: un pago se aplica una vez. */
  async function payInTransaction(tx: Tx, event: Approved): Promise<WebhookOutcome> {
    const order = await lockOrder(tx, event.orderId);
    if (!order) return 'unknown_order';
    if (order.provider !== provider.name) return 'provider_mismatch';

    if (order.status === 'PAID') {
      return order.providerPaymentId === event.providerPaymentId
        ? 'already_paid'
        : 'duplicate_payment'; // lo pagó dos veces: hay que devolver un pago a mano
    }
    if (order.status === 'REFUNDED') return 'already_reversed'; // ya se devolvió: no se entrega
    // PENDING o FAILED (un pago rechazado puede aprobarse en un reintento).
    if (event.amountCents !== order.totalCents || event.currency !== order.currency) {
      return 'amount_mismatch';
    }

    await tx.order.update({
      where: { id: order.id },
      data: { status: 'PAID', providerPaymentId: event.providerPaymentId, paidAt: new Date() },
    });

    const items = await tx.orderItem.findMany({
      where: { orderId: order.id },
      orderBy: { id: 'asc' },
      select: { imageId: true, priceCents: true },
    });
    const paid = splitTotal(
      items.map((item) => item.priceCents),
      order.totalCents,
    );
    // Solo fotos que siguen existiendo (el comprobante sobrevive aunque la foto se borre).
    const existing = new Set(
      (
        await tx.image.findMany({
          where: { id: { in: items.map((item) => item.imageId) } },
          select: { id: true },
        })
      ).map((image) => image.id),
    );
    const { count } = await tx.unlock.createMany({
      data: items.flatMap((item, i) =>
        existing.has(item.imageId)
          ? [
              {
                userId: order.userId,
                imageId: item.imageId,
                orderId: order.id,
                priceCents: paid[i] ?? 0,
                currency: order.currency,
              },
            ]
          : [],
      ),
      // Ya era suya (otro pedido pagado con la misma foto): no se duplica.
      skipDuplicates: true,
    });
    return count === items.length ? 'paid' : 'paid_with_gaps';
  }

  async function pay(event: Approved): Promise<WebhookOutcome> {
    try {
      return await prisma.$transaction((tx) => payInTransaction(tx, event));
    } catch (error) {
      // provider_payment_id es UNIQUE: ese pago ya se usó para pagar otro pedido.
      if (isUniqueViolation(error)) return 'payment_id_reused';
      throw error;
    }
  }

  async function reject(orderId: string): Promise<WebhookOutcome> {
    return prisma.$transaction(async (tx) => {
      const order = await lockOrder(tx, orderId);
      if (!order) return 'unknown_order';
      if (order.provider !== provider.name) return 'provider_mismatch';
      if (order.status !== 'PENDING') return 'ignored';
      await tx.order.update({ where: { id: order.id }, data: { status: 'FAILED' } });
      return 'marked_failed';
    });
  }

  /**
   * Devolución o contracargo de un pedido pagado: el comprador pierde las fotos de ese pedido.
   * Idempotente: se revierte una sola vez.
   */
  async function reverseInTransaction(tx: Tx, event: Reversed): Promise<WebhookOutcome> {
    const order = await lockOrderByPayment(tx, provider.name, event.providerPaymentId);
    if (!order) return 'unknown_order';
    if (order.status === 'REFUNDED') return 'already_reversed';
    if (order.status !== 'PAID') return 'ignored';

    await tx.unlock.deleteMany({ where: { orderId: order.id } });
    await tx.order.update({
      where: { id: order.id },
      data: { status: 'REFUNDED', refundedAt: new Date(), refundedCents: order.totalCents },
    });
    logger.warn({ orderId: order.id, reason: event.reason }, 'Pedido devuelto: se quitaron fotos');
    return 'reversed';
  }

  /**
   * Devolución parcial: se guarda el total devuelto y NO se quitan fotos (cuáles quitar es una
   * decisión del negocio). Idempotente: un aviso repetido o viejo no cambia nada.
   */
  async function recordPartialRefund(event: PartialRefund): Promise<WebhookOutcome> {
    return prisma.$transaction(async (tx) => {
      const order = await lockOrderByPayment(tx, provider.name, event.providerPaymentId);
      if (!order) return 'unknown_order';
      if (order.status !== 'PAID') return 'ignored';
      if (event.refundedCents >= order.totalCents) return 'ignored'; // es una devolución total
      if (event.refundedCents <= order.refundedCents) return 'already_recorded';
      await tx.order.update({
        where: { id: order.id },
        data: { refundedCents: event.refundedCents },
      });
      return 'partial_refund_recorded';
    });
  }

  /** Aprobación que ya trae una devolución parcial (Mercado Pago): primero paga. */
  async function payThenRecordRefund(event: Approved): Promise<WebhookOutcome> {
    const outcome = await pay(event);
    if (!event.refundedCents || !['paid', 'paid_with_gaps', 'already_paid'].includes(outcome)) {
      return outcome;
    }
    const refund = await recordPartialRefund({
      kind: 'partially_refunded',
      providerPaymentId: event.providerPaymentId,
      refundedCents: event.refundedCents,
    });
    return refund === 'partial_refund_recorded' ? refund : outcome;
  }

  async function applyEvent(event: PaymentEvent): Promise<WebhookOutcome> {
    switch (event.kind) {
      case 'approved':
        return payThenRecordRefund(event);
      case 'rejected':
        return reject(event.orderId);
      case 'reversed':
        return prisma.$transaction((tx) => reverseInTransaction(tx, event));
      case 'partially_refunded':
        return recordPartialRefund(event);
      case 'ignored':
        return 'ignored';
    }
  }

  /**
   * Punto de entrada de los webhooks. Verifica la firma (lanza InvalidWebhookError si no
   * es válida) y aplica el evento.
   */
  async function handleWebhook(request: WebhookRequest): Promise<WebhookOutcome> {
    const event = await provider.parseWebhook(request);
    const outcome = await applyEvent(event);
    const log = { provider: provider.name, event, outcome };
    if (HEALTHY_OUTCOMES.has(outcome)) {
      logger.info(log, 'Webhook de pago procesado');
    } else {
      // Requiere revisión humana (pago duplicado, monto distinto, etc.).
      logger.error(log, 'Webhook de pago con problemas');
    }
    return outcome;
  }

  return {
    providerName: provider.name,
    provider,
    handleWebhook,
  };
}

export type PaymentsService = ReturnType<typeof createPaymentsService>;
