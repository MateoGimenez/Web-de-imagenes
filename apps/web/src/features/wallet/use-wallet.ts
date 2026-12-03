import type { SimulatePaymentInput } from '@app/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

export function useSimulatePayment(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SimulatePaymentInput) => walletApi.simulatePayment(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: WALLET_KEY }),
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
      ]),
  });
}
