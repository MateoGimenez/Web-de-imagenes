import {
  type CreateReportInput,
  creatorImageListSchema,
  creatorImageResponseSchema,
  creatorPageSchema,
  creatorStatsResponseSchema,
  imagePageSchema,
  imageResponseSchema,
  messageResponseSchema,
  publicCreatorResponseSchema,
  signedUrlResponseSchema,
  unlockedImagePageSchema,
  type UpdateCreatorProfileInput,
  type UpdateImageInput,
} from '@app/shared';
import { apiRequest } from '../../lib/api-client';

const cursorQuery = (cursor?: string) => (cursor ? `?cursor=${encodeURIComponent(cursor)}` : '');

export const imagesApi = {
  // --- Público ---
  creators: (cursor?: string) =>
    apiRequest(`/creators${cursorQuery(cursor)}`, { schema: creatorPageSchema }),

  image: (id: string) =>
    apiRequest(`/images/${encodeURIComponent(id)}`, { schema: imageResponseSchema }),

  creator: (handle: string) =>
    apiRequest(`/creators/${encodeURIComponent(handle)}`, { schema: publicCreatorResponseSchema }),

  gallery: (handle: string, cursor?: string) =>
    apiRequest(`/creators/${encodeURIComponent(handle)}/images${cursorQuery(cursor)}`, {
      schema: imagePageSchema,
    }),

  /** Denuncia de una foto (privacidad, derechos de autor, contenido inapropiado). */
  report: (imageId: string, input: CreateReportInput) =>
    apiRequest(`/images/${encodeURIComponent(imageId)}/reports`, {
      method: 'POST',
      body: input,
      schema: messageResponseSchema,
    }),

  /** URL firmada del original (vence en pocos minutos). Solo si hay permiso. */
  originalUrl: (imageId: string) =>
    apiRequest(`/images/${encodeURIComponent(imageId)}/original`, {
      schema: signedUrlResponseSchema,
    }),

  // --- Usuario ---
  /** "Mis fotos": las que compré (o eran gratis). */
  myUnlocks: (cursor?: string) =>
    apiRequest(`/unlocks${cursorQuery(cursor)}`, { schema: unlockedImagePageSchema }),

  // --- Panel del creador ---
  myImages: () => apiRequest('/creator/images', { schema: creatorImageListSchema }),

  upload: (form: FormData) =>
    apiRequest('/creator/images', {
      method: 'POST',
      body: form,
      schema: creatorImageResponseSchema,
    }),

  update: (id: string, input: UpdateImageInput) =>
    apiRequest(`/creator/images/${id}`, {
      method: 'PATCH',
      body: input,
      schema: creatorImageResponseSchema,
    }),

  remove: (id: string) => apiRequest(`/creator/images/${id}`, { method: 'DELETE' }),

  stats: () => apiRequest('/creator/stats', { schema: creatorStatsResponseSchema }),

  updateProfile: (input: UpdateCreatorProfileInput) =>
    apiRequest('/creator/profile', { method: 'PATCH', body: input }),

  uploadProfileImage: (kind: 'avatar' | 'cover', file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiRequest(`/creator/profile/${kind}`, { method: 'POST', body: form });
  },
};
