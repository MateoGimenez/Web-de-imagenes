import type { AdjustmentInput, AdjustmentResponse } from '@app/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { conflict, HttpError } from '../../lib/http-error.js';
import { isUniqueViolation } from '../../lib/prisma.js';
import type { AuthUser } from '../auth/auth-context.js';
import { getLocked, lockWallets, postMovement, type Tx } from '../coins/ledger.js';
import { recordAction } from './admin-actions.js';

const userNotFound = () => new HttpError(404, 'NOT_FOUND', 'Usuario no encontrado');

/**
 * Ajustes manuales de coins (ADJUSTMENT). Es la única forma en que un admin mueve coins.
 * - Una sola transacción: bloquea la wallet, valida, registra el movimiento (con autor y
 *   motivo) y anota la acción en el registro del admin.
 * - Idempotente: cada formulario manda una `idempotencyKey` (única en la base); si llega
 *   dos veces, el segundo pedido devuelve el resultado del primero y no ajusta de nuevo.
 * - Nunca deja un saldo negativo.
 */
export function createAdjustmentService({ prisma }: { prisma: PrismaClient }) {
  async function findApplied(
    db: Tx | PrismaClient,
    userId: string,
    idempotencyKey: string,
  ): Promise<AdjustmentResponse | null> {
    const existing = await db.coinTransaction.findUnique({
      where: { idempotencyKey },
      select: { id: true, wallet: { select: { userId: true, balanceCoins: true } } },
    });
    if (!existing) return null;
    if (existing.wallet.userId !== userId) {
      throw conflict('IDEMPOTENCY_KEY_REUSED', 'Esa clave ya se usó para otro ajuste');
    }
    return {
      transactionId: existing.id,
      balanceCoins: existing.wallet.balanceCoins,
      alreadyApplied: true,
    };
  }

  async function adjustInTransaction(
    tx: Tx,
    admin: AuthUser,
    userId: string,
    input: AdjustmentInput,
  ): Promise<AdjustmentResponse> {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw userNotFound();

    // Con la wallet bloqueada, dos envíos del mismo formulario quedan en fila:
    // el segundo ve el movimiento que creó el primero.
    const wallet = getLocked(await lockWallets(tx, [userId]), userId);
    const applied = await findApplied(tx, userId, input.idempotencyKey);
    if (applied) return applied;

    if (wallet.balanceCoins + input.amount < 0) {
      throw conflict(
        'INSUFFICIENT_COINS',
        `El usuario tiene ${String(wallet.balanceCoins)} coins: no se le pueden quitar ${String(-input.amount)}`,
      );
    }

    const movement = await postMovement(tx, wallet, {
      type: 'ADJUSTMENT',
      amount: input.amount,
      note: input.note,
      createdById: admin.id,
      idempotencyKey: input.idempotencyKey,
    });
    const sign = input.amount > 0 ? '+' : '';
    await recordAction(tx, {
      adminId: admin.id,
      action: 'wallet.adjust',
      targetType: 'user',
      targetId: userId,
      note: `${sign}${String(input.amount)} coins: ${input.note}`,
    });
    return { transactionId: movement.id, balanceCoins: wallet.balanceCoins, alreadyApplied: false };
  }

  return {
    async adjust(admin: AuthUser, userId: string, input: AdjustmentInput) {
      try {
        return await prisma.$transaction((tx) => adjustInTransaction(tx, admin, userId, input), {
          maxWait: 5_000,
          timeout: 10_000,
        });
      } catch (error) {
        // Última barrera: el UNIQUE de idempotency_key. Nunca se ajusta dos veces.
        if (!isUniqueViolation(error)) throw error;
        const applied = await findApplied(prisma, userId, input.idempotencyKey);
        if (!applied) throw error;
        return applied;
      }
    },
  };
}

export type AdjustmentService = ReturnType<typeof createAdjustmentService>;
