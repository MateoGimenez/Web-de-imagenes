import type { TransactionListQuery, TransactionPage, Wallet } from '@app/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';

/** Lectura de la billetera. Los cambios de saldo están solo en ledger.ts. */
export function createWalletService(prisma: PrismaClient) {
  return {
    /** Saldo actual. Si todavía no tiene wallet (nunca compró ni vendió), es 0. */
    async get(userId: string): Promise<Wallet> {
      const wallet = await prisma.wallet.findUnique({
        where: { userId },
        select: { balanceCoins: true },
      });
      return { balanceCoins: wallet?.balanceCoins ?? 0 };
    },

    /** Historial de movimientos, más nuevos primero. */
    async listTransactions(
      userId: string,
      { cursor, limit }: TransactionListQuery,
    ): Promise<TransactionPage> {
      const rows = await prisma.coinTransaction.findMany({
        where: { wallet: { userId } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        select: {
          id: true,
          type: true,
          amount: true,
          balanceAfter: true,
          createdAt: true,
          image: { select: { id: true, title: true } },
        },
      });
      const page = rows.slice(0, limit);
      return {
        items: page.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })),
        nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
      };
    },
  };
}

export type WalletService = ReturnType<typeof createWalletService>;
