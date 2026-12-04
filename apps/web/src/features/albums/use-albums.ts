import type { CreateAlbumInput, UpdateAlbumInput } from '@app/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { albumsApi } from './albums-api';

/** Las portadas y fotos vienen con URLs firmadas que vencen: se refrescan cada 2 minutos. */
const SIGNED_URL_STALE_MS = 2 * 60_000;

export function useAlbums() {
  return useQuery({
    queryKey: ['albums', 'list'],
    queryFn: albumsApi.list,
    staleTime: SIGNED_URL_STALE_MS,
    refetchInterval: SIGNED_URL_STALE_MS,
  });
}

export function useAlbum(slug: string) {
  return useQuery({
    queryKey: ['albums', slug],
    queryFn: () => albumsApi.album(slug),
    staleTime: SIGNED_URL_STALE_MS,
    refetchInterval: SIGNED_URL_STALE_MS,
  });
}

export function useAlbumImages(slug: string) {
  return useInfiniteQuery({
    queryKey: ['albums', slug, 'images'],
    queryFn: ({ pageParam }) => albumsApi.images(slug, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: SIGNED_URL_STALE_MS,
    refetchInterval: SIGNED_URL_STALE_MS,
  });
}

const MY_ALBUMS_KEY = ['creator', 'albums'] as const;

export function useMyAlbums() {
  return useQuery({ queryKey: MY_ALBUMS_KEY, queryFn: albumsApi.mine });
}

/** Después de cambiar un álbum se refresca todo lo que lo muestra. */
function useInvalidateAlbums() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: MY_ALBUMS_KEY }),
      queryClient.invalidateQueries({ queryKey: ['albums'] }),
    ]);
}

export function useCreateAlbum() {
  const invalidate = useInvalidateAlbums();
  return useMutation({
    mutationFn: (input: CreateAlbumInput) => albumsApi.create(input),
    onSuccess: invalidate,
  });
}

export function useUpdateAlbum() {
  const invalidate = useInvalidateAlbums();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateAlbumInput }) =>
      albumsApi.update(id, input),
    onSuccess: invalidate,
  });
}

export function useDeleteAlbum() {
  const invalidate = useInvalidateAlbums();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => albumsApi.remove(id),
    onSuccess: async () => {
      await invalidate();
      // Las fotos de ese álbum quedaron sin álbum.
      await queryClient.invalidateQueries({ queryKey: ['creator', 'images'] });
    },
  });
}
