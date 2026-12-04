import { z } from 'zod';
import { SITE_IMAGE_SLOTS } from '../constants.js';
import { discountTiersSchema } from './pricing.js';
import { safeUrlSchema } from './urls.js';

/** Una foto que el dueño puso en la web (panel > Tu web). */
export const siteImageSchema = z.object({
  id: z.uuid(),
  slot: z.enum(SITE_IMAGE_SLOTS),
  url: safeUrlSchema,
  /** Texto alternativo (accesibilidad). */
  alt: z.string(),
  /** Solo en `sport`: el deporte ("Hockey"). En `wall`: título de la copia. */
  label: z.string().nullable(),
  sortOrder: z.number().int(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
});
export type SiteImage = z.infer<typeof siteImageSchema>;

/** GET /api/site: datos públicos del sitio que la web necesita para armarse. */
export const siteInfoSchema = z.object({
  /** WhatsApp de consultas (solo dígitos, con código de país). null = sin botón. */
  whatsappNumber: z.string().nullable(),
  /** El fotógrafo del sitio (el único que sube fotos). null hasta que se active su perfil. */
  photographerHandle: z.string().nullable(),
  /** true si cualquier cuenta puede activar un perfil de fotógrafo (CREATOR_SIGNUP=open). */
  creatorSignupOpen: z.boolean(),
  /** Moneda de todos los precios (ISO 4217). */
  currency: z.string().length(3),
  /** Descuentos por cantidad vigentes (vacío = sin descuentos). */
  discountTiers: discountTiersSchema,
  /** Fotos de la web, ordenadas. Si un lugar está vacío, la web usa sus fotos de muestra. */
  images: z.array(siteImageSchema),
});
export type SiteInfo = z.infer<typeof siteInfoSchema>;

// ---------------- Panel del dueño (fotógrafo o admin) ----------------

/** PUT /api/creator/site/settings */
export const updateSiteSettingsInputSchema = z
  .object({ discountTiers: discountTiersSchema })
  .strict();
export type UpdateSiteSettingsInput = z.infer<typeof updateSiteSettingsInputSchema>;

const altSchema = z.string().trim().max(200, 'Máximo 200 caracteres');
const labelSchema = z.string().trim().max(60, 'Máximo 60 caracteres');

/**
 * POST /api/creator/site/images (multipart: `file` + estos campos como texto).
 * Si el lugar ya está lleno (ver SITE_IMAGE_LIMITS) responde 409 SLOT_FULL.
 */
export const createSiteImageFieldsSchema = z
  .object({
    slot: z.enum(SITE_IMAGE_SLOTS),
    alt: altSchema.optional().transform((value) => value ?? ''),
    label: labelSchema
      .optional()
      .transform((value) => (value === '' || value === undefined ? null : value)),
  })
  .strict();
export type CreateSiteImageFields = z.output<typeof createSiteImageFieldsSchema>;

/** PATCH /api/creator/site/images/:id */
export const updateSiteImageInputSchema = z
  .object({
    alt: altSchema.optional(),
    label: labelSchema.nullable().optional(),
    sortOrder: z.number().int().min(0).max(1000).optional(),
  })
  .strict();
export type UpdateSiteImageInput = z.infer<typeof updateSiteImageInputSchema>;

export const siteImageResponseSchema = z.object({ image: siteImageSchema });
export const siteImageListSchema = z.object({ items: z.array(siteImageSchema) });
