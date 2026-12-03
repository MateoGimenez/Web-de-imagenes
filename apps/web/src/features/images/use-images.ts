import type { CreateReportInput, UpdateCreatorProfileInput, UpdateImageInput } from '@app/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { imagesApi } from './images-api';

/**
 * Las URLs de las imágenes vienen firmadas y vencen a los pocos minutos.
 * Por eso los datos se refrescan antes de que venzan (cada 2 minutos).
 */
const SIGNED_URL_STALE_MS = 2 * 60_000;

const MY_IMAGES_KEY = ['creator', 'images'] as const;

/** Creadores para el inicio. */
export function useCreators() {
  return useInfiniteQuery({
    queryKey: ['creators', 'list'],
    queryFn: ({ pageParam }) => imagesApi.creators(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: SIGNED_URL_STALE_MS,
    refetchInterval: SIGNED_URL_STALE_MS,
  });
}

/** Una imagen suelta (cuando se abre un enlace ?foto= que no está en la página cargada). */
export function useImage(id: string | null) {
  return useQuery({
    queryKey: ['images', id],
    queryFn: () => imagesApi.image(id ?? ''),
    enabled: id !== null,
    staleTime: SIGNED_URL_STALE_MS,
    retry: false,
  });
}

/**
 * URL firmada del original para mostrarlo en el visor. Vence a los 2 minutos:
 * se reutiliza 1 minuto y después se pide otra (hay rate limit, no pedirla en cada render).
 */
export function useOriginalUrl(imageId: string | null) {
  return useQuery({
    queryKey: ['images', imageId, 'original'],
    queryFn: () => imagesApi.originalUrl(imageId ?? ''),
    enabled: imageId !== null,
    staleTime: 60_000,
    gcTime: 90_000,
    retry: false,
  });
}

/** "Mis fotos". */
export function useMyUnlocks() {
  return useInfiniteQuery({
    queryKey: ['unlocks'],
    queryFn: ({ pageParam }) => imagesApi.myUnlocks(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: SIGNED_URL_STALE_MS,
    refetchInterval: SIGNED_URL_STALE_MS,
  });
}

export function useCreatorStats() {
  return useQuery({ queryKey: ['creator', 'stats'], queryFn: imagesApi.stats });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateCreatorProfileInput) => imagesApi.updateProfile(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['creators'] }),
  });
}

export function useUploadProfileImage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, file }: { kind: 'avatar' | 'cover'; file: File }) =>
      imagesApi.uploadProfileImage(kind, file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['creators'] }),
  });
}

export function useCreator(handle: string) {
  return useQuery({
    queryKey: ['creators', handle],
    queryFn: () => imagesApi.creator(handle),
    staleTime: SIGNED_URL_STALE_MS,
    refetchInterval: SIGNED_URL_STALE_MS,
  });
}

export function useGallery(handle: string) {
  return useInfiniteQuery({
    queryKey: ['creators', handle, 'images'],
    queryFn: ({ pageParam }) => imagesApi.gallery(handle, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: SIGNED_URL_STALE_MS,
    refetchInterval: SIGNED_URL_STALE_MS,
  });
}

export function useMyImages() {
  return useQuery({
    queryKey: MY_IMAGES_KEY,
    queryFn: imagesApi.myImages,
    staleTime: SIGNED_URL_STALE_MS,
    refetchInterval: SIGNED_URL_STALE_MS,
  });
}

/** Después de cambiar algo, se recargan el panel y las galerías públicas. */
function useInvalidateImages() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: MY_IMAGES_KEY }),
      queryClient.invalidateQueries({ queryKey: ['creators'] }),
    ]);
}

export function useUploadImage() {
  const invalidate = useInvalidateImages();
  return useMutation({ mutationFn: imagesApi.upload, onSuccess: invalidate });
}

export function useUpdateImage() {
  const invalidate = useInvalidateImages();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateImageInput }) =>
      imagesApi.update(id, input),
    onSuccess: invalidate,
  });
}

export function useDeleteImage() {
  const invalidate = useInvalidateImages();
  return useMutation({ mutationFn: imagesApi.remove, onSuccess: invalidate });
}

/**
 * Pide la URL firmada del original y la abre en otra pestaña.
 * La pestaña se abre en el mismo clic (si no, el navegador la bloquea como pop-up)
 * y recién después se le carga la URL, cuando llega del servidor.
 */
export function useOpenOriginal() {
  const mutation = useMutation({ mutationFn: imagesApi.originalUrl });

  function open(imageId: string) {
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

/** Denunciar una foto desde el visor. */
export function useReportImage() {
  return useMutation({
    mutationFn: ({ imageId, input }: { imageId: string; input: CreateReportInput }) =>
      imagesApi.report(imageId, input),
  });
}
