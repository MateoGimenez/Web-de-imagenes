import {
  adminActionPageSchema,
  adminImagePageSchema,
  adminOrderPageSchema,
  adminOverviewResponseSchema,
  adminReportPageSchema,
  adminUserListSchema,
  adminUserResponseSchema,
  type ImageStatus,
  type ModerateImageInput,
  type OrderStatus,
  type ReportStatus,
  type ResolveReportInput,
  type SetCreatorActiveInput,
  signedUrlResponseSchema,
} from '@app/shared';
import { apiRequest } from '../../lib/api-client';
import { queryString } from './query';

const id = (value: string) => encodeURIComponent(value);

export interface ImageFilters {
  status?: ImageStatus | undefined;
  reported?: boolean | undefined;
  q?: string | undefined;
}

export interface OrderFilters {
  status?: OrderStatus | undefined;
  /** Email del comprador (o parte). */
  q?: string | undefined;
}

/** Todo /api/admin/*: el servidor exige rol ADMIN en cada pedido. */
export const adminApi = {
  overview: () => apiRequest('/admin/overview', { schema: adminOverviewResponseSchema }),

  images: (filters: ImageFilters, cursor?: string) =>
    apiRequest(`/admin/images${queryString({ ...filters, cursor })}`, {
      schema: adminImagePageSchema,
    }),

  moderateImage: (imageId: string, input: ModerateImageInput) =>
    apiRequest(`/admin/images/${id(imageId)}/moderation`, { method: 'POST', body: input }),

  /** URL firmada del original para revisar una denuncia (queda registrado). */
  originalUrl: (imageId: string) =>
    apiRequest(`/admin/images/${id(imageId)}/original`, { schema: signedUrlResponseSchema }),

  reports: (status: ReportStatus, cursor?: string) =>
    apiRequest(`/admin/reports${queryString({ status, cursor })}`, {
      schema: adminReportPageSchema,
    }),

  resolveReport: (reportId: string, input: ResolveReportInput) =>
    apiRequest(`/admin/reports/${id(reportId)}/resolution`, { method: 'POST', body: input }),

  setCreatorActive: (creatorId: string, input: SetCreatorActiveInput) =>
    apiRequest(`/admin/creators/${id(creatorId)}/status`, { method: 'POST', body: input }),

  searchUsers: (q: string) =>
    apiRequest(`/admin/users${queryString({ q })}`, { schema: adminUserListSchema }),

  user: (userId: string) =>
    apiRequest(`/admin/users/${id(userId)}`, { schema: adminUserResponseSchema }),

  orders: (filters: OrderFilters, cursor?: string) =>
    apiRequest(`/admin/orders${queryString({ ...filters, cursor })}`, {
      schema: adminOrderPageSchema,
    }),

  /** `targetIds`: sin ids, todo el registro; con ids, solo lo hecho sobre esos objetivos. */
  actions: (targetIds: string[], cursor?: string) =>
    apiRequest(
      `/admin/actions${queryString({ targetId: targetIds.join(',') || undefined, cursor })}`,
      {
        schema: adminActionPageSchema,
      },
    ),
};
