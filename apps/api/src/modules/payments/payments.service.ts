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
import { type MockPaymentProvider, mockPaymentPayload } from './mock-provider.js';
import type { PaymentEvent, PaymentProvider, WebhookRequest } from './payment-provider.js';

export interface PaymentsServiceDeps {
  prisma: PrismaClient;
  provider: PaymentProvider;
  logger: Logger;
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
  | 'payment_id_reused';

interface LockedPurchase {
  id: string;
  userId: string;
  provider: string;
  status: CoinPurchaseStatus;
  coins: number;
  priceCents: number;
  currency: string;
  providerPaymentId: string | null;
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
]);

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
           provider_payment_id AS "providerPaymentId"
    FROM coin_purchases
    WHERE id = ${purchaseId}::uuid
    FOR UPDATE`;
  return rows[0];
}

export function isMockProvider(provider: PaymentProvider): provider is MockPaymentProvider {
  return provider.name === 'mock';
}

export function createPaymentsService({ prisma, provider, logger }: PaymentsServiceDeps) {
  type Approved = Extract<PaymentEvent, { kind: 'approved' }>;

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
    if (purchase.status === 'REFUNDED') return 'ignored';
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

  async function applyEvent(event: PaymentEvent): Promise<WebhookOutcome> {
    if (event.kind === 'approved') return credit(event);
    if (event.kind === 'rejected') return reject(event.purchaseId);
    return 'ignored';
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
        });
        return { purchase: toCoinPurchase(purchase), checkoutUrl: session.checkoutUrl };
      } catch (error) {
        await prisma.coinPurchase.update({
          where: { id: purchase.id },
          data: { status: 'FAILED' },
        });
        throw error;
      }
    },

    async getPurchase(userId: string, purchaseId: string): Promise<CoinPurchase> {
      return toCoinPurchase(await findOwnPurchase(userId, purchaseId));
    },

    handleWebhook,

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
