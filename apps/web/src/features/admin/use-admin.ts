import type {
  AdjustmentInput,
  ModerateImageInput,
  PackageInput,
  ReportStatus,
  ResolveReportInput,
  SetCreatorActiveInput,
  UpdatePackageInput,
} from '@app/shared';
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { adminApi, type ImageFilters, type PurchaseFilters } from './admin-api';

const ADMIN = ['admin'] as const;

const nextCursor = (page: { nextCursor: string | null }) => page.nextCursor ?? undefined;

/** Después de cualquier acción del admin se refresca todo el panel (es chico y no cachea). */
function useInvalidateAdmin() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ADMIN });
}

export function useAdminOverview() {
  return useQuery({ queryKey: [...ADMIN, 'overview'], queryFn: adminApi.overview });
}

export function useAdminImages(filters: ImageFilters) {
  return useInfiniteQuery({
    queryKey: [...ADMIN, 'images', filters],
    queryFn: ({ pageParam }) => adminApi.images(filters, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    placeholderData: keepPreviousData,
  });
}

export function useAdminReports(status: ReportStatus) {
  return useInfiniteQuery({
    queryKey: [...ADMIN, 'reports', status],
    queryFn: ({ pageParam }) => adminApi.reports(status, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    placeholderData: keepPreviousData,
  });
}

export function useModerateImage() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({ imageId, input }: { imageId: string; input: ModerateImageInput }) =>
      adminApi.moderateImage(imageId, input),
    onSuccess: invalidate,
  });
}

export function useResolveReport() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({ reportId, input }: { reportId: string; input: ResolveReportInput }) =>
      adminApi.resolveReport(reportId, input),
    onSuccess: invalidate,
  });
}

export function useSetCreatorActive() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({ creatorId, input }: { creatorId: string; input: SetCreatorActiveInput }) =>
      adminApi.setCreatorActive(creatorId, input),
    onSuccess: invalidate,
  });
}

/** Abre el original en otra pestaña (la URL firmada vence en minutos). */
export function useAdminOpenOriginal() {
  const invalidate = useInvalidateAdmin();
  const mutation = useMutation({ mutationFn: adminApi.originalUrl, onSuccess: invalidate });

  function open(imageId: string) {
    // La pestaña se abre ya (dentro del clic) para que el navegador no la bloquee.
    const tab = window.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    mutation.mutate(imageId, {
      onSuccess: ({ url }) => {
        if (tab) tab.location.href = url;
        else window.location.assign(url);
      },
      onError: () => tab?.close(),
    });
  }

  return { open, isPending: mutation.isPending, error: mutation.error };
}

export function useAdminUserSearch(q: string) {
  return useQuery({
    queryKey: [...ADMIN, 'users', 'search', q],
    queryFn: () => adminApi.searchUsers(q),
    enabled: q.length >= 3,
    placeholderData: keepPreviousData,
  });
}

export function useAdminUser(userId: string | null) {
  return useQuery({
    queryKey: [...ADMIN, 'users', userId],
    queryFn: () => adminApi.user(userId ?? ''),
    enabled: userId !== null,
  });
}

export function useAdminUserTransactions(userId: string) {
  return useInfiniteQuery({
    queryKey: [...ADMIN, 'users', userId, 'transactions'],
    queryFn: ({ pageParam }) => adminApi.userTransactions(userId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
  });
}

export function useAdjustCoins(userId: string) {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: (input: AdjustmentInput) => adminApi.adjust(userId, input),
    onSuccess: invalidate,
  });
}

export function useAdminPurchases(filters: PurchaseFilters) {
  return useInfiniteQuery({
    queryKey: [...ADMIN, 'purchases', filters],
    queryFn: ({ pageParam }) => adminApi.purchases(filters, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
    placeholderData: keepPreviousData,
  });
}

export function useSettleTransfer() {
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({
      purchaseId,
      decision,
    }: {
      purchaseId: string;
      decision: 'approve' | 'reject';
    }) => adminApi.settleTransfer(purchaseId, decision),
    onSuccess: invalidate,
  });
}

export function useAdminPackages() {
  return useQuery({ queryKey: [...ADMIN, 'packages'], queryFn: adminApi.packages });
}

export function useSavePackage() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateAdmin();
  return useMutation({
    mutationFn: ({ packageId, input }: { packageId: string | null; input: PackageInput }) =>
      packageId === null
        ? adminApi.createPackage(input)
        : adminApi.updatePackage(packageId, input satisfies UpdatePackageInput),
    onSuccess: () =>
      Promise.all([
        invalidate(),
        // La tienda de la billetera también muestra los paquetes.
        queryClient.invalidateQueries({ queryKey: ['coin-packages'] }),
      ]),
  });
}

/** Registro de acciones (todas, o las de un usuario/foto/paquete). */
/**
 * Registro de acciones, de a páginas ("Cargar más"): todo (sin ids) o solo lo hecho sobre
 * esos objetivos (p. ej. la cuenta y el perfil de fotógrafo de un usuario).
 */
export function useAdminActions(targetIds: string[] = []) {
  return useInfiniteQuery({
    queryKey: [...ADMIN, 'actions', ...targetIds],
    queryFn: ({ pageParam }) => adminApi.actions(targetIds, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor,
  });
}
