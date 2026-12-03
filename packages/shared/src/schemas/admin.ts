import { z } from 'zod';
import { isValidPriceForCurrency, wholeUnitsMessage } from '../currency.js';
import { safeUrlSchema } from './urls.js';
import {
  COIN_PURCHASE_STATUSES,
  IMAGE_STATUSES,
  REPORT_REASONS,
  REPORT_STATUSES,
  USER_ROLES,
} from '../constants.js';
import { coinAmountSchema } from './coins.js';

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
  unlocks: z.number().int(),
  /** Comisiones cobradas por la plataforma (coins). */
  feeCoins: coinAmountSchema,
  /** Coins que hoy están en todas las billeteras. */
  coinsInWallets: coinAmountSchema,
  /** Ventas de coins acreditadas, por moneda (en centavos). */
  revenue: z.array(
    z.object({
      currency: z.string().length(3),
      purchases: z.number().int(),
      priceCents: z.number().int(),
    }),
  ),
  /** Devoluciones y contracargos con coins que no se pudieron recuperar. */
  unrecovered: z.object({ purchases: z.number().int(), coins: coinAmountSchema }),
  feePercent: z.number().int().min(0).max(100),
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
  priceCoins: z.number().int().nullable(),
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

// ---------------- Usuarios y ajustes de coins ----------------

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
  balanceCoins: coinAmountSchema,
  unlockCount: z.number().int(),
  purchaseCount: z.number().int(),
  creator: z
    .object({ id: z.uuid(), handle: z.string(), displayName: z.string(), isActive: z.boolean() })
    .nullable(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;
export const adminUserListSchema = z.object({ items: z.array(adminUserSchema) });
export const adminUserResponseSchema = z.object({ user: adminUserSchema });

/** Tope de un ajuste manual, para frenar errores de tipeo (un cero de más). */
export const MAX_ADJUSTMENT_COINS = 100_000;

export const adjustmentInputSchema = z
  .object({
    /** Positivo = se suman coins; negativo = se quitan. Entero y nunca 0. */
    amount: z
      .number()
      .int('Tiene que ser un número entero')
      .min(-MAX_ADJUSTMENT_COINS, `Máximo ${String(MAX_ADJUSTMENT_COINS)} coins por ajuste`)
      .max(MAX_ADJUSTMENT_COINS, `Máximo ${String(MAX_ADJUSTMENT_COINS)} coins por ajuste`)
      .refine((value) => value !== 0, 'El ajuste no puede ser 0'),
    note: adminNoteSchema,
    /** La genera el panel una vez por formulario: un doble envío no ajusta dos veces. */
    idempotencyKey: z.uuid(),
  })
  .strict();
export type AdjustmentInput = z.infer<typeof adjustmentInputSchema>;

export const adjustmentResponseSchema = z.object({
  transactionId: z.uuid(),
  balanceCoins: coinAmountSchema,
  /** true si ese mismo ajuste ya se había aplicado (no se volvió a aplicar). */
  alreadyApplied: z.boolean(),
});
export type AdjustmentResponse = z.infer<typeof adjustmentResponseSchema>;

export const setCreatorActiveInputSchema = z
  .object({ isActive: z.boolean(), note: adminNoteSchema })
  .strict();
export type SetCreatorActiveInput = z.infer<typeof setCreatorActiveInputSchema>;

// ---------------- Compras ----------------

/**
 * Casos para revisar a mano:
 * - unrecovered: devolución o contracargo con coins que el usuario ya había gastado.
 * - partial_refund: devolución parcial (las coins no se tocaron).
 * - dispute_won: contracargo ganado (las coins se quitaron y no volvieron solas).
 */
export const PURCHASE_REVIEWS = ['unrecovered', 'partial_refund', 'dispute_won'] as const;
export type PurchaseReview = (typeof PURCHASE_REVIEWS)[number];

export const adminPurchaseQuerySchema = z.object({
  status: z.enum(COIN_PURCHASE_STATUSES).optional(),
  /** Compras que el equipo tiene que mirar (ver PURCHASE_REVIEWS). */
  review: z.enum(PURCHASE_REVIEWS).optional(),
  /** Email del comprador (o parte). */
  q: searchText,
  ...cursorQuery,
});
export type AdminPurchaseQuery = z.infer<typeof adminPurchaseQuerySchema>;

export const adminPurchaseSchema = z.object({
  id: z.uuid(),
  status: z.enum(COIN_PURCHASE_STATUSES),
  provider: z.string(),
  providerPaymentId: z.string().nullable(),
  coins: z.number().int(),
  priceCents: z.number().int(),
  currency: z.string().length(3),
  createdAt: z.iso.datetime(),
  paidAt: z.iso.datetime().nullable(),
  refundedAt: z.iso.datetime().nullable(),
  unrecoveredCoins: z.number().int(),
  /** Total devuelto en una devolución parcial (centavos). 0 si no hubo. */
  refundedCents: z.number().int(),
  disputeWonAt: z.iso.datetime().nullable(),
  user: z.object({ id: z.uuid(), email: z.string() }),
});
export type AdminPurchase = z.infer<typeof adminPurchaseSchema>;
export const adminPurchasePageSchema = z.object({
  items: z.array(adminPurchaseSchema),
  nextCursor: z.string().nullable(),
});
export type AdminPurchasePage = z.infer<typeof adminPurchasePageSchema>;

// ---------------- Paquetes de coins ----------------

export const adminPackageSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  coins: z.number().int().positive(),
  priceCents: z.number().int().positive(),
  currency: z.string().length(3),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  purchaseCount: z.number().int(),
});
export type AdminPackage = z.infer<typeof adminPackageSchema>;
export const adminPackageListSchema = z.object({ items: z.array(adminPackageSchema) });
export const adminPackageResponseSchema = z.object({ package: adminPackageSchema });

/** Datos editables de un paquete. Precio en centavos enteros. */
const packageFieldsSchema = z
  .object({
    name: z.string().trim().min(1, 'Poné un nombre').max(60, 'Máximo 60 caracteres'),
    coins: z
      .number()
      .int('Tiene que ser entero')
      .positive('Tiene que ser mayor que 0')
      .max(10_000_000),
    priceCents: z
      .number()
      .int('Tiene que ser entero (en centavos)')
      .positive('Tiene que ser mayor que 0')
      .max(100_000_000_00),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Código de 3 letras, p. ej. ARS'),
    isActive: z.boolean(),
    sortOrder: z.number().int().min(0).max(1000),
  })
  .strict();

/** En monedas sin centavos (JPY, CLP…) el precio tiene que ser entero. */
function checkPriceForCurrency(
  value: { priceCents?: number | undefined; currency?: string | undefined },
  ctx: z.RefinementCtx,
): void {
  if (value.priceCents === undefined || value.currency === undefined) return;
  if (!isValidPriceForCurrency(value.priceCents, value.currency)) {
    ctx.addIssue({
      code: 'custom',
      path: ['priceCents'],
      message: wholeUnitsMessage(value.currency),
    });
  }
}

export const packageInputSchema = packageFieldsSchema.superRefine(checkPriceForCurrency);
export type PackageInput = z.infer<typeof packageInputSchema>;

/**
 * Si cambia solo el precio o solo la moneda, la combinación final se revisa en la API
 * (acá no se conoce el otro valor).
 */
export const updatePackageInputSchema = packageFieldsSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'No hay cambios')
  .superRefine(checkPriceForCurrency);
export type UpdatePackageInput = z.infer<typeof updatePackageInputSchema>;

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
