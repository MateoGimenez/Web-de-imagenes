import {
  type AdjustmentInput,
  adjustmentResponseSchema,
  adminActionPageSchema,
  adminImagePageSchema,
  adminOverviewResponseSchema,
  adminPackageListSchema,
  adminPackageResponseSchema,
  adminPurchasePageSchema,
  adminReportPageSchema,
  adminUserListSchema,
  adminUserResponseSchema,
  coinPurchaseResponseSchema,
  type CoinPurchaseStatus,
  type ImageStatus,
  type ModerateImageInput,
  type PackageInput,
  type PurchaseReview,
  type ReportStatus,
  type ResolveReportInput,
  type SetCreatorActiveInput,
  signedUrlResponseSchema,
  transactionPageSchema,
  type UpdatePackageInput,
} from '@app/shared';
import { apiRequest } from '../../lib/api-client';
import { queryString } from './query';

const id = (value: string) => encodeURIComponent(value);

export interface ImageFilters {
  status?: ImageStatus | undefined;
  reported?: boolean | undefined;
  q?: string | undefined;
}

export interface PurchaseFilters {
  status?: CoinPurchaseStatus | undefined;
  review?: PurchaseReview | undefined;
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

  userTransactions: (userId: string, cursor?: string) =>
    apiRequest(`/admin/users/${id(userId)}/transactions${queryString({ cursor })}`, {
      schema: transactionPageSchema,
    }),

  adjust: (userId: string, input: AdjustmentInput) =>
    apiRequest(`/admin/users/${id(userId)}/adjustments`, {
      method: 'POST',
      body: input,
      schema: adjustmentResponseSchema,
    }),

  purchases: (filters: PurchaseFilters, cursor?: string) =>
    apiRequest(`/admin/purchases${queryString({ ...filters, cursor })}`, {
      schema: adminPurchasePageSchema,
    }),

  /** Transferencia: confirmar que la plata llegó (acredita las coins) o que no llegó. */
  settleTransfer: (purchaseId: string, decision: 'approve' | 'reject') =>
    apiRequest(`/admin/purchases/${id(purchaseId)}/${decision}`, {
      method: 'POST',
      schema: coinPurchaseResponseSchema,
    }),

  packages: () => apiRequest('/admin/packages', { schema: adminPackageListSchema }),

  createPackage: (input: PackageInput) =>
    apiRequest('/admin/packages', {
      method: 'POST',
      body: input,
      schema: adminPackageResponseSchema,
    }),

  updatePackage: (packageId: string, input: UpdatePackageInput) =>
    apiRequest(`/admin/packages/${id(packageId)}`, {
      method: 'PATCH',
      body: input,
      schema: adminPackageResponseSchema,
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
