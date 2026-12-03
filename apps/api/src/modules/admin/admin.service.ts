import type {
  AdminActionPage,
  AdminActionQuery,
  AdminOverview,
  AdminPackage,
  AdminPurchasePage,
  AdminPurchaseQuery,
  AdminUser,
  AdminUserQuery,
  PackageInput,
  UpdatePackageInput,
  PurchaseReview,
} from '@app/shared';
import { isValidPriceForCurrency, wholeUnitsMessage } from '@app/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { badRequest, HttpError } from '../../lib/http-error.js';
import { isRecordNotFound } from '../../lib/prisma.js';
import type { AuthUser } from '../auth/auth-context.js';
import { recordAction } from './admin-actions.js';
import { describePackage, describePackageChanges } from './package-notes.js';

const USER_SELECT = {
  id: true,
  email: true,
  role: true,
  emailVerifiedAt: true,
  createdAt: true,
  wallet: { select: { balanceCoins: true } },
  creatorProfile: { select: { id: true, handle: true, displayName: true, isActive: true } },
  _count: { select: { unlocks: true, coinPurchases: true } },
} as const satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof USER_SELECT }>;

function toAdminUser(row: UserRow): AdminUser {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    emailVerified: row.emailVerifiedAt !== null,
    createdAt: row.createdAt.toISOString(),
    balanceCoins: row.wallet?.balanceCoins ?? 0,
    unlockCount: row._count.unlocks,
    purchaseCount: row._count.coinPurchases,
    creator: row.creatorProfile,
  };
}

const PACKAGE_SELECT = {
  id: true,
  name: true,
  coins: true,
  priceCents: true,
  currency: true,
  isActive: true,
  sortOrder: true,
  _count: { select: { purchases: true } },
} as const satisfies Prisma.CoinPackageSelect;

function toAdminPackage(row: Prisma.CoinPackageGetPayload<{ select: typeof PACKAGE_SELECT }>) {
  const { _count, ...rest } = row;
  return { ...rest, purchaseCount: _count.purchases } satisfies AdminPackage;
}

const iso = (date: Date | null) => date?.toISOString() ?? null;

/** Qué compras entran en cada caso "para revisar". */
const REVIEW_FILTERS: Record<PurchaseReview, Prisma.CoinPurchaseWhereInput> = {
  unrecovered: { unrecoveredCoins: { gt: 0 } },
  partial_refund: { status: 'PAID', refundedCents: { gt: 0 } },
  dispute_won: { disputeWonAt: { not: null } },
};

/** Consultas del panel de admin y gestión de paquetes. No mueve coins. */
export function createAdminService({
  prisma,
  platformFeePercent,
}: {
  prisma: PrismaClient;
  platformFeePercent: number;
}) {
  return {
    async overview(): Promise<AdminOverview> {
      const [users, creators, publishedImages, openReports, unlocks, fees, wallets, revenue, lost] =
        await Promise.all([
          prisma.user.count(),
          prisma.creatorProfile.count({ where: { isActive: true } }),
          prisma.image.count({ where: { status: 'PUBLISHED' } }),
          prisma.report.count({ where: { status: 'OPEN' } }),
          prisma.unlock.count(),
          prisma.unlock.aggregate({ _sum: { feeCoins: true } }),
          prisma.wallet.aggregate({ _sum: { balanceCoins: true } }),
          prisma.coinPurchase.groupBy({
            by: ['currency'],
            where: { status: 'PAID' },
            _count: { _all: true },
            _sum: { priceCents: true },
            orderBy: { currency: 'asc' },
          }),
          prisma.coinPurchase.aggregate({
            where: { unrecoveredCoins: { gt: 0 } },
            _count: { _all: true },
            _sum: { unrecoveredCoins: true },
          }),
        ]);
      return {
        users,
        creators,
        publishedImages,
        openReports,
        unlocks,
        feeCoins: fees._sum.feeCoins ?? 0,
        coinsInWallets: wallets._sum.balanceCoins ?? 0,
        revenue: revenue.map((row) => ({
          currency: row.currency,
          purchases: row._count._all,
          priceCents: row._sum.priceCents ?? 0,
        })),
        unrecovered: { purchases: lost._count._all, coins: lost._sum.unrecoveredCoins ?? 0 },
        feePercent: platformFeePercent,
      };
    },

    async searchUsers({ q, limit }: AdminUserQuery): Promise<AdminUser[]> {
      const rows = await prisma.user.findMany({
        where: {
          OR: [
            { email: { contains: q.toLowerCase() } },
            { creatorProfile: { handle: { contains: q.toLowerCase() } } },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        select: USER_SELECT,
      });
      return rows.map(toAdminUser);
    },

    async getUser(userId: string): Promise<AdminUser> {
      const row = await prisma.user.findUnique({ where: { id: userId }, select: USER_SELECT });
      if (!row) throw new HttpError(404, 'NOT_FOUND', 'Usuario no encontrado');
      return toAdminUser(row);
    },

    async listPurchases(query: AdminPurchaseQuery): Promise<AdminPurchasePage> {
      const rows = await prisma.coinPurchase.findMany({
        where: {
          ...(query.status && { status: query.status }),
          ...(query.review && REVIEW_FILTERS[query.review]),
          ...(query.q && { user: { email: { contains: query.q.toLowerCase() } } }),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
        ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
        select: {
          id: true,
          status: true,
          provider: true,
          providerPaymentId: true,
          coins: true,
          priceCents: true,
          currency: true,
          createdAt: true,
          paidAt: true,
          refundedAt: true,
          unrecoveredCoins: true,
          refundedCents: true,
          disputeWonAt: true,
          user: { select: { id: true, email: true } },
        },
      });
      const page = rows.slice(0, query.limit);
      return {
        items: page.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
          paidAt: iso(row.paidAt),
          refundedAt: iso(row.refundedAt),
          disputeWonAt: iso(row.disputeWonAt),
        })),
        nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
      };
    },

    async listPackages(): Promise<AdminPackage[]> {
      const rows = await prisma.coinPackage.findMany({
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: PACKAGE_SELECT,
      });
      return rows.map(toAdminPackage);
    },

    /**
     * Las compras guardan coins y precio al momento de iniciarse, así que cambiar un paquete
     * no afecta compras ya empezadas. Los paquetes no se borran: se desactivan.
     */
    async createPackage(admin: AuthUser, input: PackageInput): Promise<AdminPackage> {
      return prisma.$transaction(async (tx) => {
        const row = await tx.coinPackage.create({ data: input, select: PACKAGE_SELECT });
        await recordAction(tx, {
          adminId: admin.id,
          action: 'package.create',
          targetType: 'package',
          targetId: row.id,
          note: describePackage(input),
        });
        return toAdminPackage(row);
      });
    },

    async updatePackage(
      admin: AuthUser,
      packageId: string,
      input: UpdatePackageInput,
    ): Promise<AdminPackage> {
      try {
        return await prisma.$transaction(async (tx) => {
          // Se bloquea la fila para describir bien el cambio aunque otro admin edite a la vez.
          const [before] = await tx.$queryRaw<PackageInput[]>`
            SELECT name, coins, price_cents AS "priceCents", currency,
                   is_active AS "isActive", sort_order AS "sortOrder"
            FROM coin_packages WHERE id = ${packageId}::uuid FOR UPDATE`;
          if (!before) throw new HttpError(404, 'NOT_FOUND', 'Paquete no encontrado');
          // Si cambia solo el precio o solo la moneda, se revisa cómo queda la combinación.
          const currency = input.currency ?? before.currency;
          if (!isValidPriceForCurrency(input.priceCents ?? before.priceCents, currency)) {
            throw badRequest('INVALID_PRICE_FOR_CURRENCY', wholeUnitsMessage(currency));
          }
          const row = await tx.coinPackage.update({
            where: { id: packageId },
            // Solo los campos que vinieron (sin `undefined`).
            data: Object.fromEntries(
              Object.entries(input).filter(([, value]) => value !== undefined),
            ),
            select: PACKAGE_SELECT,
          });
          await recordAction(tx, {
            adminId: admin.id,
            action: 'package.update',
            targetType: 'package',
            targetId: packageId,
            note: describePackageChanges(before, input),
          });
          return toAdminPackage(row);
        });
      } catch (error) {
        if (isRecordNotFound(error)) throw new HttpError(404, 'NOT_FOUND', 'Paquete no encontrado');
        throw error;
      }
    },

    /** Acciones del admin, de la más nueva a la más vieja (todas o de un objetivo). */
    async listActions(query: AdminActionQuery): Promise<AdminActionPage> {
      const rows = await prisma.adminAction.findMany({
        where: query.targetId ? { targetId: { in: query.targetId } } : {},
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: query.limit + 1,
        ...(query.cursor && { cursor: { id: query.cursor }, skip: 1 }),
        select: {
          id: true,
          action: true,
          targetType: true,
          targetId: true,
          note: true,
          createdAt: true,
          admin: { select: { email: true } },
        },
      });
      const page = rows.slice(0, query.limit);
      return {
        items: page.map(({ admin, createdAt, ...row }) => ({
          ...row,
          createdAt: createdAt.toISOString(),
          adminEmail: admin.email,
        })),
        nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
      };
    },
  };
}

export type AdminService = ReturnType<typeof createAdminService>;
