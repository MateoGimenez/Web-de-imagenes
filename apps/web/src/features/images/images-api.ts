import {
  creatorImageListSchema,
  creatorImageResponseSchema,
  imagePageSchema,
  publicCreatorResponseSchema,
  signedUrlResponseSchema,
  type UpdateImageInput,
} from '@app/shared';
import { apiRequest } from '../../lib/api-client';

export const imagesApi = {
  // --- Público ---
  creator: (handle: string) =>
    apiRequest(`/creators/${encodeURIComponent(handle)}`, { schema: publicCreatorResponseSchema }),

  gallery: (handle: string, cursor?: string) => {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
    return apiRequest(`/creators/${encodeURIComponent(handle)}/images${query}`, {
      schema: imagePageSchema,
    });
  },

  /** URL firmada del original (vence en pocos minutos). Solo si hay permiso. */
  originalUrl: (imageId: string) =>
    apiRequest(`/images/${imageId}/original`, { schema: signedUrlResponseSchema }),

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
};
