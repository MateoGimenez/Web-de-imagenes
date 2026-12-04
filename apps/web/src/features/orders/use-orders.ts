import type { SimulatePaymentInput } from '@app/shared';
import {
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ordersApi } from './orders-api';

export const ORDERS_KEY = ['orders'] as const;

/** La consulta de espera de un pedido (`useOrderUntilSettled`): ['orders', id, 'settle']. */
const isSettleQuery = (key: readonly unknown[]) => key[2] === 'settle';

/**
 * Lo que cambia cuando un pedido se paga: las galerías (access), "Mis fotos" y todo lo que
 * cuelga de ['orders'] (el historial de Mi cuenta es ['orders', 'mine']). No invalida la
 * consulta de espera del pedido (se llama desde adentro de ella: sería un bucle).
 */
export function refreshAfterPayment(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({
      queryKey: ORDERS_KEY,
      predicate: (query) => !isSettleQuery(query.queryKey),
    }),
    queryClient.invalidateQueries({ queryKey: ['unlocks'] }),
    queryClient.invalidateQueries({ queryKey: ['images'] }),
    queryClient.invalidateQueries({ queryKey: ['creators'] }),
    queryClient.invalidateQueries({ queryKey: ['albums'] }),
  ]);
}

/** Crea el pedido. La redirección a la pasarela la decide quien llama (después de limpiar). */
export function useCreateOrder() {
  return useMutation({ mutationFn: ordersApi.create });
}

/** Historial de compras ("Mis compras"), más nuevo primero. */
export function useOrders() {
  return useInfiniteQuery({
    queryKey: [...ORDERS_KEY, 'list'],
    queryFn: ({ pageParam }) => ordersApi.list(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}

export function useOrder(id: string) {
  return useQuery({
    queryKey: [...ORDERS_KEY, id],
    queryFn: () => ordersApi.order(id),
  });
}

const POLL_MS = 2_000;
/** Después de este tiempo se deja de consultar (el aviso de la pasarela puede tardar). */
const POLL_LIMIT_MS = 2 * 60_000;

/**
 * Estado de un pedido al volver de Mercado Pago. El usuario suele volver ANTES de que llegue el
 * aviso (webhook), así que se consulta cada 2 s mientras siga pendiente (hasta 2 minutos).
 * Cuando se resuelve, se recargan las galerías y "Mis fotos".
 */
export function useOrderUntilSettled(id: string) {
  const queryClient = useQueryClient();
  const [expired, setExpired] = useState(false);
  // Cada "Consultar de nuevo" abre otra ventana de espera.
  const [round, setRound] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => {
      setExpired(true);
    }, POLL_LIMIT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [round]);
  const query = useQuery({
    queryKey: [...ORDERS_KEY, id, 'settle'],
    queryFn: async () => {
      const result = await ordersApi.order(id);
      if (result.order.status !== 'PENDING') await refreshAfterPayment(queryClient);
      return result;
    },
    refetchInterval: (q) =>
      q.state.data?.order.status === 'PENDING' && !expired ? POLL_MS : false,
  });
  return {
    ...query,
    gaveUp: expired && query.data?.order.status === 'PENDING',
    /** Volver a consultar después de rendirse (botón "Consultar de nuevo"). */
    retry: () => {
      setExpired(false);
      setRound((n) => n + 1);
      void query.refetch();
    },
  };
}

export function useSimulatePayment(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SimulatePaymentInput) => ordersApi.simulate(id, input),
    onSuccess: () => refreshAfterPayment(queryClient),
  });
}
