import type {
  CoinPackage,
  CoinPurchase,
  CoinPurchaseStatus,
  CreatePurchaseResponse,
  SimulatePaymentInput,
} from '@app/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { HttpError } from '../../lib/http-error.js';
import type { Logger } from '../../lib/logger.js';
import { isUniqueViolation } from '../../lib/prisma.js';
import type { AuthUser } from '../auth/auth-context.js';
import { getLocked, lockWallets, postMovement, type Tx } from '../coins/ledger.js';
import { recordAction } from '../admin/admin-actions.js';
import { type MockPaymentProvider, mockPaymentPayload } from './mock-provider.js';
import { TRANSFER_PROVIDER, transferPaymentId } from './transfer-provider.js';
import {
  type PaymentEvent,
  type PaymentProvider,
  PaymentProviderError,
  type WebhookRequest,
} from './payment-provider.js';

export interface PaymentsServiceDeps {
  prisma: PrismaClient;
  provider: PaymentProvider;
  logger: Logger;
  /** URL pública de la web: a dónde vuelve el usuario después de pagar. */
  appUrl: string;
}

/** Qué pasó con un webhook. Siempre se responde 200 (salvo firma inválida) y se registra. */
export type WebhookOutcome =
  | 'credited'
  | 'already_credited'
  | 'marked_failed'
  | 'ignored'
  | 'unknown_purchase'
  | 'provider_mismatch'
  | 'amount_mismatch'
  | 'duplicate_payment'
  | 'payment_id_reused'
  | 'reversed'
  | 'already_reversed'
  | 'reversed_with_shortfall'
  /** Devolución parcial anotada: las coins no se tocan, el equipo decide. */
  | 'partial_refund_recorded'
  /** Contracargo ganado anotado: hay coins para devolver con un ajuste. */
  | 'dispute_won_recorded'
  /** El mismo aviso ya se había anotado. */
  | 'already_recorded';

interface LockedPurchase {
  id: string;
  userId: string;
  provider: string;
  status: CoinPurchaseStatus;
  coins: number;
  priceCents: number;
  currency: string;
  providerPaymentId: string | null;
  refundedCents: number;
  disputeWonAt: Date | null;
}

const PURCHASE_SELECT = {
  id: true,
  status: true,
  coins: true,
  priceCents: true,
  currency: true,
  createdAt: true,
  paidAt: true,
} as const;

function toCoinPurchase(row: {
  id: string;
  status: CoinPurchaseStatus;
  coins: number;
  priceCents: number;
  currency: string;
  createdAt: Date;
  paidAt: Date | null;
}): CoinPurchase {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    paidAt: row.paidAt?.toISOString() ?? null,
  };
}

const HEALTHY_OUTCOMES = new Set<WebhookOutcome>([
  'credited',
  'already_credited',
  'marked_failed',
  'ignored',
  'reversed',
  'already_reversed',
  'already_recorded',
]);

const REVERSAL_NOTES = {
  refund: 'Compra devuelta por la pasarela',
  chargeback: 'Contracargo del pago',
} as const;

const purchaseNotFound = () => new HttpError(404, 'NOT_FOUND', 'Compra no encontrada');

/** Bloquea la compra: dos webhooks iguales al mismo tiempo se procesan de a uno. */
async function lockPurchase(tx: Tx, purchaseId: string): Promise<LockedPurchase | undefined> {
  const rows = await tx.$queryRaw<LockedPurchase[]>`
    SELECT id,
           user_id             AS "userId",
           provider,
           status::text        AS status,
           coins,
           price_cents         AS "priceCents",
           currency,
           provider_payment_id AS "providerPaymentId",
           refunded_cents      AS "refundedCents",
           dispute_won_at      AS "disputeWonAt"
    FROM coin_purchases
    WHERE id = ${purchaseId}::uuid
    FOR UPDATE`;
  return rows[0];
}

/** Igual que lockPurchase, pero buscando por el id del pago en la pasarela. */
async function lockPurchaseByPayment(
  tx: Tx,
  provider: string,
  providerPaymentId: string,
): Promise<LockedPurchase | undefined> {
  const rows = await tx.$queryRaw<LockedPurchase[]>`
    SELECT id,
           user_id             AS "userId",
           provider,
           status::text        AS status,
           coins,
           price_cents         AS "priceCents",
           currency,
           provider_payment_id AS "providerPaymentId",
           refunded_cents      AS "refundedCents",
           dispute_won_at      AS "disputeWonAt"
    FROM coin_purchases
    WHERE provider = ${provider} AND provider_payment_id = ${providerPaymentId}
    FOR UPDATE`;
  return rows[0];
}

export function isMockProvider(provider: PaymentProvider): provider is MockPaymentProvider {
  return provider.name === 'mock';
}

export function createPaymentsService({ prisma, provider, logger, appUrl }: PaymentsServiceDeps) {
  type Approved = Extract<PaymentEvent, { kind: 'approved' }>;
  type Reversed = Extract<PaymentEvent, { kind: 'reversed' }>;
  type PartialRefund = Extract<PaymentEvent, { kind: 'partially_refunded' }>;

  /** Acredita las coins de un pago aprobado. Idempotente: el mismo pago nunca suma dos veces. */
  async function creditInTransaction(tx: Tx, event: Approved): Promise<WebhookOutcome> {
    const purchase = await lockPurchase(tx, event.purchaseId);
    if (!purchase) return 'unknown_purchase';
    if (purchase.provider !== provider.name) return 'provider_mismatch';

    if (purchase.status === 'PAID') {
      return purchase.providerPaymentId === event.providerPaymentId
        ? 'already_credited'
        : 'duplicate_payment'; // la pagó dos veces: hay que devolver un pago a mano
    }
    if (purchase.status === 'REFUNDED') return 'already_reversed'; // ya se devolvió: no se acredita
    // PENDING o FAILED (un pago rechazado puede aprobarse en un reintento).
    if (event.amountCents !== purchase.priceCents || event.currency !== purchase.currency) {
      return 'amount_mismatch';
    }

    await tx.coinPurchase.update({
      where: { id: purchase.id },
      data: { status: 'PAID', providerPaymentId: event.providerPaymentId, paidAt: new Date() },
    });
    const wallets = await lockWallets(tx, [purchase.userId]);
    await postMovement(tx, getLocked(wallets, purchase.userId), {
      type: 'PURCHASE',
      amount: purchase.coins,
      coinPurchaseId: purchase.id,
    });
    return 'credited';
  }

  async function credit(event: Approved): Promise<WebhookOutcome> {
    try {
      return await prisma.$transaction((tx) => creditInTransaction(tx, event));
    } catch (error) {
      // provider_payment_id es UNIQUE: ese pago ya se usó para acreditar otra compra.
      if (isUniqueViolation(error)) return 'payment_id_reused';
      throw error;
    }
  }

  async function reject(purchaseId: string): Promise<WebhookOutcome> {
    return prisma.$transaction(async (tx) => {
      const purchase = await lockPurchase(tx, purchaseId);
      if (!purchase) return 'unknown_purchase';
      if (purchase.provider !== provider.name) return 'provider_mismatch';
      if (purchase.status !== 'PENDING') return 'ignored';
      await tx.coinPurchase.update({ where: { id: purchase.id }, data: { status: 'FAILED' } });
      return 'marked_failed';
    });
  }

  /**
   * Devolución o contracargo de un pago ya acreditado: se quitan las coins de la compra.
   * Si el usuario ya gastó parte, se quita lo que tenga (el saldo nunca queda negativo) y lo
   * que falta queda en `unrecovered_coins` para revisión. Idempotente: se revierte una sola vez.
   */
  async function reverseInTransaction(tx: Tx, event: Reversed): Promise<WebhookOutcome> {
    const purchase = await lockPurchaseByPayment(tx, provider.name, event.providerPaymentId);
    if (!purchase) return 'unknown_purchase';
    if (purchase.status === 'REFUNDED') return 'already_reversed';
    if (purchase.status !== 'PAID') return 'ignored';

    const wallets = await lockWallets(tx, [purchase.userId]);
    const wallet = getLocked(wallets, purchase.userId);
    const recovered = Math.min(wallet.balanceCoins, purchase.coins);
    const unrecovered = purchase.coins - recovered;
    if (recovered > 0) {
      await postMovement(tx, wallet, {
        type: 'PURCHASE_REVERSAL',
        amount: -recovered,
        coinPurchaseId: purchase.id,
        note: REVERSAL_NOTES[event.reason],
      });
    }
    await tx.coinPurchase.update({
      where: { id: purchase.id },
      data: { status: 'REFUNDED', refundedAt: new Date(), unrecoveredCoins: unrecovered },
    });
    return unrecovered > 0 ? 'reversed_with_shortfall' : 'reversed';
  }

  /**
   * Devolución parcial: se guarda el total devuelto y NO se quitan coins (cuántas quitar es una
   * decisión del negocio). Idempotente: un aviso repetido o viejo no cambia nada.
   */
  async function recordPartialRefund(event: PartialRefund): Promise<WebhookOutcome> {
    return prisma.$transaction(async (tx) => {
      const purchase = await lockPurchaseByPayment(tx, provider.name, event.providerPaymentId);
      if (!purchase) return 'unknown_purchase';
      if (purchase.status !== 'PAID') return 'ignored';
      if (event.refundedCents >= purchase.priceCents) return 'ignored'; // es una devolución total
      if (event.refundedCents <= purchase.refundedCents) return 'already_recorded';
      await tx.coinPurchase.update({
        where: { id: purchase.id },
        data: { refundedCents: event.refundedCents },
      });
      return 'partial_refund_recorded';
    });
  }

  /** Contracargo ganado: las coins se quitaron al abrirse; queda marcado para devolverlas. */
  async function recordDisputeWon(providerPaymentId: string): Promise<WebhookOutcome> {
    return prisma.$transaction(async (tx) => {
      const purchase = await lockPurchaseByPayment(tx, provider.name, providerPaymentId);
      if (!purchase) return 'unknown_purchase';
      if (purchase.status !== 'REFUNDED') return 'ignored';
      if (purchase.disputeWonAt) return 'already_recorded';
      await tx.coinPurchase.update({
        where: { id: purchase.id },
        data: { disputeWonAt: new Date() },
      });
      return 'dispute_won_recorded';
    });
  }

  /** Aprobación que ya trae una devolución parcial (Mercado Pago): primero acredita. */
  async function creditThenRecordRefund(event: Approved): Promise<WebhookOutcome> {
    const outcome = await credit(event);
    if (!event.refundedCents || (outcome !== 'credited' && outcome !== 'already_credited')) {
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
        return creditThenRecordRefund(event);
      case 'rejected':
        return reject(event.purchaseId);
      case 'reversed':
        return prisma.$transaction((tx) => reverseInTransaction(tx, event));
      case 'partially_refunded':
        return recordPartialRefund(event);
      case 'dispute_won':
        return recordDisputeWon(event.providerPaymentId);
      case 'ignored':
        return 'ignored';
    }
  }

  /**
   * Punto de entrada de los webhooks. Verifica la firma (lanza InvalidWebhookError si no
   * es válida) y aplica el evento. ÚNICO camino por el que una compra suma coins.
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

  async function findOwnPurchase(userId: string, purchaseId: string) {
    const purchase = await prisma.coinPurchase.findFirst({
      where: { id: purchaseId, userId },
      select: PURCHASE_SELECT,
    });
    if (!purchase) throw purchaseNotFound();
    return purchase;
  }

  async function getPurchaseById(purchaseId: string): Promise<CoinPurchase> {
    const purchase = await prisma.coinPurchase.findUnique({
      where: { id: purchaseId },
      select: PURCHASE_SELECT,
    });
    if (!purchase) throw purchaseNotFound();
    return toCoinPurchase(purchase);
  }

  return {
    providerName: provider.name,
    supportsSimulation: isMockProvider(provider),

    async listPackages(): Promise<CoinPackage[]> {
      return prisma.coinPackage.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { coins: 'asc' }],
        select: { id: true, name: true, coins: true, priceCents: true, currency: true },
      });
    },

    /**
     * Inicia una compra: la registra como PENDING (con coins y precio "congelados")
     * y pide el checkout a la pasarela. Acá NO se acredita nada.
     */
    async createPurchase(user: AuthUser, packageId: string): Promise<CreatePurchaseResponse> {
      const pack = await prisma.coinPackage.findFirst({ where: { id: packageId, isActive: true } });
      if (!pack) throw new HttpError(404, 'NOT_FOUND', 'Paquete no encontrado');

      const purchase = await prisma.coinPurchase.create({
        data: {
          userId: user.id,
          packageId: pack.id,
          provider: provider.name,
          coins: pack.coins,
          priceCents: pack.priceCents,
          currency: pack.currency,
        },
        select: PURCHASE_SELECT,
      });

      try {
        const session = await provider.createCheckout({
          purchaseId: purchase.id,
          description: pack.name,
          coins: pack.coins,
          priceCents: pack.priceCents,
          currency: pack.currency,
          payerEmail: user.email,
          returnUrl: `${appUrl}/pagos/resultado/${purchase.id}`,
          cancelUrl: `${appUrl}/cuenta`,
        });
        return { purchase: toCoinPurchase(purchase), checkoutUrl: session.checkoutUrl };
      } catch (error) {
        await prisma.coinPurchase.update({
          where: { id: purchase.id },
          data: { status: 'FAILED' },
        });
        if (!(error instanceof PaymentProviderError)) throw error;
        logger.error({ err: error, purchaseId: purchase.id }, 'La pasarela no creó el checkout');
        throw new HttpError(
          502,
          'PAYMENT_PROVIDER_ERROR',
          'No pudimos conectar con la pasarela de pago. Probá de nuevo en unos minutos.',
        );
      }
    },

    async getPurchase(userId: string, purchaseId: string): Promise<CoinPurchase> {
      return toCoinPurchase(await findOwnPurchase(userId, purchaseId));
    },

    handleWebhook,

    /** true si se cobra por transferencia (un admin aprueba cada compra a mano). */
    usesTransfers: provider.name === TRANSFER_PROVIDER,

    /**
     * Un admin confirma que la transferencia llegó: se acreditan las coins por el mismo camino
     * que un pago aprobado por la pasarela (idempotente, con el monto que se congeló al crear
     * la compra). También acepta compras que el mantenimiento dio por vencidas (FAILED): la
     * plata puede llegar tarde.
     */
    async approveTransfer(admin: AuthUser, purchaseId: string): Promise<CoinPurchase> {
      if (provider.name !== TRANSFER_PROVIDER) throw purchaseNotFound();
      try {
        const outcome = await prisma.$transaction(async (tx) => {
          const purchase = await lockPurchase(tx, purchaseId);
          if (!purchase) return 'unknown_purchase' as const;
          const result = await creditInTransaction(tx, {
            kind: 'approved',
            purchaseId,
            providerPaymentId: transferPaymentId(purchaseId),
            amountCents: purchase.priceCents,
            currency: purchase.currency,
          });
          if (result === 'credited') {
            await recordAction(tx, {
              adminId: admin.id,
              action: 'purchase.approve',
              targetType: 'purchase',
              targetId: purchaseId,
            });
          }
          return result;
        });
        if (outcome === 'unknown_purchase') throw purchaseNotFound();
        if (outcome === 'provider_mismatch') {
          throw new HttpError(409, 'NOT_A_TRANSFER', 'Esta compra no se pagó por transferencia');
        }
        if (outcome === 'already_reversed') {
          throw new HttpError(409, 'PURCHASE_NOT_PENDING', 'Esta compra ya fue devuelta');
        }
        logger.info({ purchaseId, outcome, adminId: admin.id }, 'Transferencia aprobada');
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new HttpError(409, 'PURCHASE_NOT_PENDING', 'Esta compra ya fue procesada');
        }
        throw error;
      }
      return getPurchaseById(purchaseId);
    },

    /** Un admin marca que la transferencia no llegó (o no coincide): la compra queda fallida. */
    async rejectTransfer(admin: AuthUser, purchaseId: string): Promise<CoinPurchase> {
      if (provider.name !== TRANSFER_PROVIDER) throw purchaseNotFound();
      const outcome = await prisma.$transaction(async (tx) => {
        const purchase = await lockPurchase(tx, purchaseId);
        if (!purchase) return 'unknown_purchase' as const;
        if (purchase.provider !== provider.name) return 'provider_mismatch' as const;
        if (purchase.status !== 'PENDING') return 'not_pending' as const;
        await tx.coinPurchase.update({ where: { id: purchase.id }, data: { status: 'FAILED' } });
        await recordAction(tx, {
          adminId: admin.id,
          action: 'purchase.reject',
          targetType: 'purchase',
          targetId: purchaseId,
        });
        return 'rejected' as const;
      });
      if (outcome === 'unknown_purchase') throw purchaseNotFound();
      if (outcome === 'provider_mismatch') {
        throw new HttpError(409, 'NOT_A_TRANSFER', 'Esta compra no se pagó por transferencia');
      }
      if (outcome === 'not_pending') {
        throw new HttpError(409, 'PURCHASE_NOT_PENDING', 'Esta compra ya fue procesada');
      }
      return getPurchaseById(purchaseId);
    },

    /**
     * Solo pasarela de prueba: el usuario "paga" en /pagos/prueba/:id.
     * Arma un webhook firmado como lo haría la pasarela y lo pasa por handleWebhook,
     * así recorre exactamente la misma verificación que uno real.
     */
    async simulatePayment(
      user: AuthUser,
      purchaseId: string,
      { outcome }: SimulatePaymentInput,
    ): Promise<CoinPurchase> {
      if (!isMockProvider(provider)) throw new HttpError(404, 'NOT_FOUND', 'Recurso no encontrado');
      const purchase = await findOwnPurchase(user.id, purchaseId);
      if (purchase.status !== 'PENDING') {
        throw new HttpError(409, 'PURCHASE_NOT_PENDING', 'Esta compra ya fue procesada');
      }
      await handleWebhook(provider.buildWebhook(mockPaymentPayload(purchase, outcome)));
      return toCoinPurchase(await findOwnPurchase(user.id, purchaseId));
    },
  };
}

export type PaymentsService = ReturnType<typeof createPaymentsService>;
