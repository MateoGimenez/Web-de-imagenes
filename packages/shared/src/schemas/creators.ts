import { z } from 'zod';
import { safeUrlSchema } from './urls.js';

export const creatorDisplayNameSchema = z
  .string()
  .trim()
  .min(2, 'Nombre demasiado corto')
  .max(60, 'Nombre demasiado largo');

export const creatorBioSchema = z
  .string()
  .trim()
  .max(500, 'La descripción puede tener hasta 500 caracteres');

export const updateCreatorProfileInputSchema = z
  .object({
    displayName: creatorDisplayNameSchema.optional(),
    bio: creatorBioSchema.nullable().optional(),
  })
  .strict();
export type UpdateCreatorProfileInput = z.infer<typeof updateCreatorProfileInputSchema>;

/** Perfil público de un creador. */
export const publicCreatorSchema = z.object({
  handle: z.string(),
  displayName: z.string(),
  bio: z.string().nullable(),
  avatarUrl: safeUrlSchema.nullable(),
  coverUrl: safeUrlSchema.nullable(),
  imageCount: z.number().int(),
});
export type PublicCreator = z.infer<typeof publicCreatorSchema>;

export const publicCreatorResponseSchema = z.object({ creator: publicCreatorSchema });

/** Listado público de creadores (inicio). Solo creadores activos con fotos publicadas. */
export const creatorListQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(48).default(24),
});
export type CreatorListQuery = z.infer<typeof creatorListQuerySchema>;

export const creatorPageSchema = z.object({
  items: z.array(publicCreatorSchema),
  nextCursor: z.string().nullable(),
});
export type CreatorPage = z.infer<typeof creatorPageSchema>;

/**
 * Resumen de ventas del creador. Sale de los desbloqueos (precio y comisión "congelados"
 * al momento de cada venta), así que no cambia si después se modifica el precio o la comisión.
 */
export const creatorStatsSchema = z.object({
  salesCount: z.number().int().nonnegative(),
  grossCoins: z.number().int().nonnegative(),
  feeCoins: z.number().int().nonnegative(),
  netCoins: z.number().int().nonnegative(),
  /** Comisión vigente hoy (para ventas futuras), en porcentaje entero. */
  feePercent: z.number().int().min(0).max(100),
});
export type CreatorStats = z.infer<typeof creatorStatsSchema>;
export const creatorStatsResponseSchema = z.object({ stats: creatorStatsSchema });
