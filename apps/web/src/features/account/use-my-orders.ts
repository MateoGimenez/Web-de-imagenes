import { type Order, orderPageSchema } from '@app/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api-client';

/** Las miniaturas vienen firmadas y vencen: se refrescan cada 2 minutos. */
const SIGNED_URL_STALE_MS = 2 * 60_000;

/** Bajo ['orders'] para que el pago (que invalida ['orders']) también refresque el historial. */
export const MY_ORDERS_KEY = ['orders', 'mine'] as const;

const cursorQuery = (cursor?: string) => (cursor ? `?cursor=${encodeURIComponent(cursor)}` : '');

/** Historial de compras del usuario, más nuevo primero. */
export function useMyOrders() {
  return useInfiniteQuery({
    queryKey: MY_ORDERS_KEY,
    queryFn: ({ pageParam }) =>
      apiRequest(`/orders${cursorQuery(pageParam)}`, { schema: orderPageSchema }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: SIGNED_URL_STALE_MS,
    refetchInterval: SIGNED_URL_STALE_MS,
  });
}

/** Un pago que quedó a medias hace poco (más viejo se da por abandonado). */
const PENDING_RECENT_MS = 48 * 60 * 60_000;

export function recentPendingOrder(orders: Order[], now = Date.now()): Order | undefined {
  return orders.find(
    (order) =>
      order.status === 'PENDING' && now - new Date(order.createdAt).getTime() < PENDING_RECENT_MS,
  );
}
