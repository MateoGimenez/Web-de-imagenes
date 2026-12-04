import type { UpdateSiteImageInput, UpdateSiteSettingsInput } from '@app/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { type SiteImageUpload, siteAdminApi } from './site-admin-api';

const OWNER_IMAGES = ['creator', 'site', 'images'] as const;

/** Después de cada cambio se refrescan el panel y lo que ve el público (/api/site). */
function useInvalidateSite() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: OWNER_IMAGES }),
      queryClient.invalidateQueries({ queryKey: ['site'] }),
    ]);
}

export function useOwnerSiteImages() {
  return useQuery({ queryKey: OWNER_IMAGES, queryFn: siteAdminApi.images });
}

/** Subida con progreso (0 a 1; null cuando no hay una en curso). */
export function useUploadSiteImage() {
  const invalidate = useInvalidateSite();
  const [progress, setProgress] = useState<number | null>(null);
  const mutation = useMutation({
    mutationFn: (input: SiteImageUpload) => siteAdminApi.upload(input, setProgress),
    onMutate: () => {
      setProgress(0);
    },
    onSettled: () => {
      setProgress(null);
    },
    onSuccess: invalidate,
  });
  return { ...mutation, progress };
}

export function useUpdateSiteImage() {
  const invalidate = useInvalidateSite();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateSiteImageInput }) =>
      siteAdminApi.update(id, input),
    onSuccess: invalidate,
  });
}

/**
 * Reordenar: se renumera todo el lugar (0, 10, 20…) y se mandan solo las que cambiaron. Así
 * funciona aunque dos fotos tengan el mismo número de orden.
 */
export function useReorderSiteImages() {
  const invalidate = useInvalidateSite();
  return useMutation({
    mutationFn: async (changes: { id: string; sortOrder: number }[]) => {
      for (const { id, sortOrder } of changes) {
        await siteAdminApi.update(id, { sortOrder });
      }
    },
    onSettled: invalidate,
  });
}

export function useDeleteSiteImage() {
  const invalidate = useInvalidateSite();
  return useMutation({ mutationFn: siteAdminApi.remove, onSuccess: invalidate });
}

export function useSaveSiteSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateSiteSettingsInput) => siteAdminApi.saveSettings(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['site'] }),
  });
}
