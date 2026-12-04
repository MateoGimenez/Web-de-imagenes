import { z } from 'zod';
import { safeUrlSchema } from './urls.js';
import {
  IMAGE_STATUSES,
  ORDER_STATUSES,
  REPORT_REASONS,
  REPORT_STATUSES,
  USER_ROLES,
} from '../constants.js';

// ---------------- Denuncias (cualquier usuario) ----------------

export const createReportInputSchema = z
  .object({
    reason: z.enum(REPORT_REASONS),
    details: z
      .string()
      .trim()
      .max(1000, 'Máximo 1000 caracteres')
      .optional()
      .transform((value) => (value === '' ? undefined : value)),
  })
  .strict();
export type CreateReportInput = z.infer<typeof createReportInputSchema>;

// ---------------- Comunes del panel ----------------

/** Motivo obligatorio de toda acción del admin (queda en el registro). */
export const adminNoteSchema = z
  .string()
  .trim()
  .min(3, 'Escribí el motivo (al menos 3 caracteres)')
  .max(500, 'Máximo 500 caracteres');

const cursorQuery = {
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
};

/** Texto de búsqueda opcional en una query string (vacío = sin filtro). */
const searchText = z
  .string()
  .trim()
  .max(120)
  .optional()
  .transform((value) => (value === '' ? undefined : value));

// ---------------- Resumen ----------------

export const adminOverviewSchema = z.object({
  users: z.number().int(),
  creators: z.number().int(),
  publishedImages: z.number().int(),
  openReports: z.number().int(),
  /** Fotos vendidas. */
  unlocks: z.number().int(),
  paidOrders: z.number().int(),
  /** Total cobrado en pedidos pagados (centavos, moneda del sitio). */
  revenueCents: z.number().int().nonnegative(),
  currency: z.string().length(3),
  /** Pedidos devueltos o con contracargo (las fotos se quitaron al comprador). */
  refundedOrders: z.number().int(),
});
export type AdminOverview = z.infer<typeof adminOverviewSchema>;
export const adminOverviewResponseSchema = z.object({ overview: adminOverviewSchema });

// ---------------- Moderación de imágenes ----------------

export const adminImageQuerySchema = z.object({
  status: z.enum(IMAGE_STATUSES).optional(),
  /** Solo las que tienen denuncias abiertas. */
  reported: z.stringbool().optional(),
  /** Busca en el título o el usuario del fotógrafo. */
  q: searchText,
  ...cursorQuery,
});
export type AdminImageQuery = z.infer<typeof adminImageQuerySchema>;

export const adminImageSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  status: z.enum(IMAGE_STATUSES),
  isPaid: z.boolean(),
  priceCents: z.number().int().nullable(),
  /** Miniatura pública (con marca de agua si es paga). */
  thumbUrl: safeUrlSchema.nullable(),
  createdAt: z.iso.datetime(),
  creator: z.object({
    id: z.uuid(),
    handle: z.string(),
    displayName: z.string(),
    isActive: z.boolean(),
  }),
  unlockCount: z.number().int(),
  openReports: z.number().int(),
});
export type AdminImage = z.infer<typeof adminImageSchema>;
export const adminImagePageSchema = z.object({
  items: z.array(adminImageSchema),
  nextCursor: z.string().nullable(),
});
export type AdminImagePage = z.infer<typeof adminImagePageSchema>;

export const moderateImageInputSchema = z
  .object({ action: z.enum(['remove', 'restore']), note: adminNoteSchema })
  .strict();
export type ModerateImageInput = z.infer<typeof moderateImageInputSchema>;

// ---------------- Denuncias (admin) ----------------

export const adminReportQuerySchema = z.object({
  status: z.enum(REPORT_STATUSES).default('OPEN'),
  ...cursorQuery,
});
export type AdminReportQuery = z.infer<typeof adminReportQuerySchema>;

export const adminReportSchema = z.object({
  id: z.uuid(),
  reason: z.enum(REPORT_REASONS),
  details: z.string().nullable(),
  status: z.enum(REPORT_STATUSES),
  createdAt: z.iso.datetime(),
  resolvedAt: z.iso.datetime().nullable(),
  reporterEmail: z.string().nullable(),
  image: z.object({
    id: z.uuid(),
    title: z.string(),
    status: z.enum(IMAGE_STATUSES),
    thumbUrl: safeUrlSchema.nullable(),
    creatorHandle: z.string(),
  }),
});
export type AdminReport = z.infer<typeof adminReportSchema>;
export const adminReportPageSchema = z.object({
  items: z.array(adminReportSchema),
  nextCursor: z.string().nullable(),
});
export type AdminReportPage = z.infer<typeof adminReportPageSchema>;

/** Cerrar una denuncia: descartarla, o darle la razón y retirar la foto. */
export const resolveReportInputSchema = z
  .object({ resolution: z.enum(['dismiss', 'remove_image']), note: adminNoteSchema })
  .strict();
export type ResolveReportInput = z.infer<typeof resolveReportInputSchema>;

// ---------------- Usuarios ----------------

export const adminUserQuerySchema = z.object({
  /** Email o usuario de fotógrafo (o parte). */
  q: z.string().trim().min(3, 'Escribí al menos 3 caracteres').max(120),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type AdminUserQuery = z.infer<typeof adminUserQuerySchema>;

export const adminUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  role: z.enum(USER_ROLES),
  emailVerified: z.boolean(),
  createdAt: z.iso.datetime(),
  unlockCount: z.number().int(),
  /** Pedidos pagados. */
  orderCount: z.number().int(),
  creator: z
    .object({ id: z.uuid(), handle: z.string(), displayName: z.string(), isActive: z.boolean() })
    .nullable(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;
export const adminUserListSchema = z.object({ items: z.array(adminUserSchema) });
export const adminUserResponseSchema = z.object({ user: adminUserSchema });

export const setCreatorActiveInputSchema = z
  .object({ isActive: z.boolean(), note: adminNoteSchema })
  .strict();
export type SetCreatorActiveInput = z.infer<typeof setCreatorActiveInputSchema>;

// ---------------- Pedidos ----------------

export const adminOrderQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  /** Email del comprador (o parte). */
  q: searchText,
  ...cursorQuery,
});
export type AdminOrderQuery = z.infer<typeof adminOrderQuerySchema>;

export const adminOrderSchema = z.object({
  id: z.uuid(),
  status: z.enum(ORDER_STATUSES),
  provider: z.string(),
  providerPaymentId: z.string().nullable(),
  itemCount: z.number().int(),
  subtotalCents: z.number().int(),
  discountCents: z.number().int(),
  totalCents: z.number().int(),
  currency: z.string().length(3),
  createdAt: z.iso.datetime(),
  paidAt: z.iso.datetime().nullable(),
  refundedAt: z.iso.datetime().nullable(),
  user: z.object({ id: z.uuid(), email: z.string() }),
});
export type AdminOrder = z.infer<typeof adminOrderSchema>;
export const adminOrderPageSchema = z.object({
  items: z.array(adminOrderSchema),
  nextCursor: z.string().nullable(),
});
export type AdminOrderPage = z.infer<typeof adminOrderPageSchema>;

// ---------------- Registro de acciones ----------------

export const adminActionSchema = z.object({
  id: z.uuid(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.uuid(),
  note: z.string().nullable(),
  createdAt: z.iso.datetime(),
  adminEmail: z.string(),
});
export type AdminAction = z.infer<typeof adminActionSchema>;
export const adminActionQuerySchema = z.object({
  /**
   * Solo las acciones sobre estos objetivos (foto, usuario, fotógrafo…): uno o varios ids
   * separados por coma (p. ej. la cuenta y el perfil de fotógrafo de una persona).
   */
  targetId: z
    .string()
    .transform((value) => value.split(','))
    .pipe(z.array(z.uuid()).min(1).max(5))
    .optional(),
  ...cursorQuery,
});
export type AdminActionQuery = z.infer<typeof adminActionQuerySchema>;
export const adminActionPageSchema = z.object({
  items: z.array(adminActionSchema),
  nextCursor: z.string().nullable(),
});
export type AdminActionPage = z.infer<typeof adminActionPageSchema>;
