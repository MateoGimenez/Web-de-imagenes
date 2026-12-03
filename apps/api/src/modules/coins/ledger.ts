import type { CoinTransactionType } from '@app/shared';
import type { Prisma } from '../../generated/prisma/client.js';

/**
 * Operaciones de bajo nivel sobre el libro contable.
 * TODAS se usan dentro de una transacción de Postgres (`tx`) y con las wallets ya bloqueadas.
 * Ningún otro código del proyecto toca `wallets.balance_coins`.
 */

export type Tx = Prisma.TransactionClient;

/** Wallet bloqueada con SELECT ... FOR UPDATE. `balanceCoins` se mantiene al día en memoria. */
export interface LockedWallet {
  id: string;
  userId: string;
  balanceCoins: number;
}

/** Crea las wallets que falten (sin fallar si otra transacción las crea al mismo tiempo). */
async function ensureWallets(tx: Tx, userIds: readonly string[]): Promise<void> {
  await tx.wallet.createMany({
    data: userIds.map((userId) => ({ userId })),
    skipDuplicates: true, // ON CONFLICT DO NOTHING
  });
}

/**
 * Bloquea las wallets de los usuarios hasta el fin de la transacción.
 * Siempre en el mismo orden (por id): dos desbloqueos cruzados no pueden trabarse (deadlock).
 */
export async function lockWallets(
  tx: Tx,
  userIds: readonly string[],
): Promise<Map<string, LockedWallet>> {
  const unique = [...new Set(userIds)];
  await ensureWallets(tx, unique);
  const rows = await tx.$queryRaw<LockedWallet[]>`
    SELECT id, user_id AS "userId", balance_coins AS "balanceCoins"
    FROM wallets
    WHERE user_id = ANY(${unique}::uuid[])
    ORDER BY id
    FOR UPDATE`;
  const byUser = new Map(rows.map((row) => [row.userId, row]));
  if (byUser.size !== unique.length) throw new Error('No se pudieron bloquear las wallets');
  return byUser;
}

export function getLocked(wallets: Map<string, LockedWallet>, userId: string): LockedWallet {
  const wallet = wallets.get(userId);
  if (!wallet) throw new Error(`Wallet de ${userId} no bloqueada`);
  return wallet;
}

export interface Movement {
  type: CoinTransactionType;
  /** Positivo = entra a la wallet; negativo = sale. Entero distinto de 0. */
  amount: number;
  imageId?: string;
  unlockId?: string;
  coinPurchaseId?: string;
  /** Aclaración para auditoría (p. ej. por qué se revirtió una compra). */
  note?: string;
  /** Admin que hizo el ajuste (solo ADJUSTMENT). */
  createdById?: string;
  /** Clave del panel de admin para no aplicar dos veces el mismo ajuste (solo ADJUSTMENT). */
  idempotencyKey?: string;
}

/**
 * Registra un movimiento: actualiza el saldo y agrega la fila (inmutable) al libro.
 * La validación de saldo suficiente la hace quien llama; esto es la última barrera
 * antes de los CHECK de la base.
 */
export async function postMovement(
  tx: Tx,
  wallet: LockedWallet,
  movement: Movement,
): Promise<{ id: string }> {
  const { amount } = movement;
  if (!Number.isSafeInteger(amount) || amount === 0) {
    throw new Error(`Monto inválido para ${movement.type}: ${String(amount)}`);
  }
  const balanceAfter = wallet.balanceCoins + amount;
  if (balanceAfter < 0) throw new Error(`Saldo negativo en la wallet ${wallet.id}`);

  await tx.wallet.update({ where: { id: wallet.id }, data: { balanceCoins: balanceAfter } });
  const row = await tx.coinTransaction.create({
    select: { id: true },
    data: {
      walletId: wallet.id,
      type: movement.type,
      amount,
      balanceAfter,
      imageId: movement.imageId ?? null,
      unlockId: movement.unlockId ?? null,
      coinPurchaseId: movement.coinPurchaseId ?? null,
      note: movement.note ?? null,
      createdById: movement.createdById ?? null,
      idempotencyKey: movement.idempotencyKey ?? null,
    },
  });
  wallet.balanceCoins = balanceAfter;
  return row;
}
