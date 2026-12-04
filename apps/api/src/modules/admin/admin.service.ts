import type {
  AdminActionPage,
  AdminActionQuery,
  AdminOrderPage,
  AdminOrderQuery,
  AdminOverview,
  AdminUser,
  AdminUserQuery,
} from '@app/shared';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { HttpError } from '../../lib/http-error.js';

const USER_SELECT = {
  id: true,
  email: true,
  role: true,
  emailVerifiedAt: true,
  createdAt: true,
  creatorProfile: { select: { id: true, handle: true, displayName: true, isActive: true } },
  _count: { select: { unlocks: true, orders: { where: { status: 'PAID' } } } },
} as const satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof USER_SELECT }>;

function toAdminUser(row: UserRow): AdminUser {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    emailVerified: row.emailVerifiedAt !== null,
    createdAt: row.createdAt.toISOString(),
    unlockCount: row._count.unlocks,
    orderCount: row._count.orders,
    creator: row.creatorProfile,
  };
}

const iso = (date: Date | null) => date?.toISOString() ?? null;

/** Consultas del panel de admin (solo lectura). */
export function createAdminService({
  prisma,
  currency,
}: {
  prisma: PrismaClient;
  /** Moneda de los precios (SITE_CURRENCY). */
  currency: string;
}) {
  return {
    async overview(): Promise<AdminOverview> {
      const [users, creators, publishedImages, openReports, unlocks, paid, refundedOrders] =
        await Promise.all([
          prisma.user.count(),
          prisma.creatorProfile.count({ where: { isActive: true } }),
          prisma.image.count({ where: { status: 'PUBLISHED' } }),
          prisma.report.count({ where: { status: 'OPEN' } }),
          prisma.unlock.count(),
          prisma.order.aggregate({
            where: { status: 'PAID', currency },
            _count: { _all: true },
            _sum: { totalCents: true, refundedCents: true },
          }),
          prisma.order.count({ where: { status: 'REFUNDED' } }),
        ]);
      return {
        users,
        creators,
        publishedImages,
        openReports,
        unlocks,
        paidOrders: paid._count._all,
        // Lo cobrado menos las devoluciones parciales.
        revenueCents: (paid._sum.totalCents ?? 0) - (paid._sum.refundedCents ?? 0),
        currency,
        refundedOrders,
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

    async listOrders(query: AdminOrderQuery): Promise<AdminOrderPage> {
      const rows = await prisma.order.findMany({
        where: {
          ...(query.status && { status: query.status }),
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
          subtotalCents: true,
          discountCents: true,
          totalCents: true,
          currency: true,
          createdAt: true,
          paidAt: true,
          refundedAt: true,
          user: { select: { id: true, email: true } },
          _count: { select: { items: true } },
        },
      });
      const page = rows.slice(0, query.limit);
      return {
        items: page.map(({ _count, ...row }) => ({
          ...row,
          itemCount: _count.items,
          createdAt: row.createdAt.toISOString(),
          paidAt: iso(row.paidAt),
          refundedAt: iso(row.refundedAt),
        })),
        nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
      };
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
