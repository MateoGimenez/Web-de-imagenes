import {
  albumListSchema,
  albumResponseSchema,
  type CreateAlbumInput,
  creatorAlbumListSchema,
  creatorAlbumResponseSchema,
  imagePageSchema,
  type UpdateAlbumInput,
} from '@app/shared';
import { apiRequest } from '../../lib/api-client';

const slugPath = (slug: string) => `/albums/${encodeURIComponent(slug)}`;

export const albumsApi = {
  // --- Público ---
  list: () => apiRequest('/albums', { schema: albumListSchema }),
  album: (slug: string) => apiRequest(slugPath(slug), { schema: albumResponseSchema }),
  images: (slug: string, cursor?: string) =>
    apiRequest(`${slugPath(slug)}/images${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, {
      schema: imagePageSchema,
    }),

  // --- Panel del fotógrafo ---
  mine: () => apiRequest('/creator/albums', { schema: creatorAlbumListSchema }),
  create: (input: CreateAlbumInput) =>
    apiRequest('/creator/albums', {
      method: 'POST',
      body: input,
      schema: creatorAlbumResponseSchema,
    }),
  update: (id: string, input: UpdateAlbumInput) =>
    apiRequest(`/creator/albums/${id}`, {
      method: 'PATCH',
      body: input,
      schema: creatorAlbumResponseSchema,
    }),
  remove: (id: string) => apiRequest(`/creator/albums/${id}`, { method: 'DELETE' }),
};
