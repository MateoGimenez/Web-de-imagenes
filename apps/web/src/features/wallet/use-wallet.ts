import type { SimulatePaymentInput } from '@app/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { walletApi } from './wallet-api';

const WALLET_KEY = ['wallet'] as const;

/** Saldo del usuario. `enabled` = false para visitantes (no hay sesión). */
export function useWallet(enabled = true) {
  return useQuery({ queryKey: [...WALLET_KEY, 'balance'], queryFn: walletApi.wallet, enabled });
}

export function useTransactions() {
  return useInfiniteQuery({
    queryKey: [...WALLET_KEY, 'transactions'],
    queryFn: ({ pageParam }) => walletApi.transactions(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}

export function useCoinPackages() {
  return useQuery({
    queryKey: ['coin-packages'],
    queryFn: walletApi.packages,
    staleTime: 5 * 60_000,
  });
}

/** Inicia la compra y manda al usuario a la pasarela de pago. */
export function useStartPurchase() {
  return useMutation({
    mutationFn: walletApi.startPurchase,
    onSuccess: ({ checkoutUrl }) => {
      window.location.assign(checkoutUrl);
    },
  });
}

export function usePurchase(id: string) {
  return useQuery({
    queryKey: [...WALLET_KEY, 'purchases', id],
    queryFn: () => walletApi.purchase(id),
  });
}

const POLL_MS = 2_000;
/** Después de este tiempo se deja de consultar (el aviso de la pasarela puede tardar). */
const POLL_LIMIT_MS = 2 * 60_000;

/**
 * Estado de una compra al volver de la pasarela. El usuario suele volver ANTES de que llegue
 * el aviso (webhook), así que se consulta cada 2 s mientras siga pendiente (hasta 2 minutos).
 */
export function usePurchaseUntilSettled(id: string) {
  const queryClient = useQueryClient();
  // Pasado el límite se deja de consultar (y la página explica que puede tardar).
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setExpired(true);
    }, POLL_LIMIT_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  const query = useQuery({
    queryKey: [...WALLET_KEY, 'purchases', id, 'settle'],
    queryFn: async () => {
      const result = await walletApi.purchase(id);
      // Si ya se resolvió, se refresca el saldo del encabezado.
      if (result.purchase.status !== 'PENDING') {
        await queryClient.invalidateQueries({ queryKey: [...WALLET_KEY, 'balance'] });
      }
      return result;
    },
    refetchInterval: (q) =>
      q.state.data?.purchase.status === 'PENDING' && !expired ? POLL_MS : false,
  });
  return { ...query, gaveUp: expired && query.data?.purchase.status === 'PENDING' };
}

export function useSimulatePayment(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SimulatePaymentInput) => walletApi.simulatePayment(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: WALLET_KEY }),
  });
}

/** Desbloquea las fotos del carrito. Después se recargan el saldo y las galerías. */
export function useUnlockBatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: walletApi.unlockBatch,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: WALLET_KEY }),
        queryClient.invalidateQueries({ queryKey: ['creators'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['images'] }),
        queryClient.invalidateQueries({ queryKey: ['unlocks'] }),
      ]),
  });
}

/** Desbloquea una imagen. Después se recargan el saldo y las galerías (cambia `access`). */
export function useUnlockImage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: walletApi.unlock,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: WALLET_KEY }),
        queryClient.invalidateQueries({ queryKey: ['creators'] }),
        queryClient.invalidateQueries({ queryKey: ['images'] }),
        queryClient.invalidateQueries({ queryKey: ['unlocks'] }),
      ]),
  });
}
