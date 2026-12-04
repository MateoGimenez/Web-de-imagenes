import { z } from 'zod';

/** Datos bancarios para pagar por transferencia (los que no se configuraron vienen en null). */
export const transferDetailsSchema = z.object({
  alias: z.string().nullable(),
  cbu: z.string().nullable(),
  holder: z.string().nullable(),
  bank: z.string().nullable(),
  cuit: z.string().nullable(),
});
export type TransferDetails = z.infer<typeof transferDetailsSchema>;

/** GET /api/site: datos públicos del sitio que la web necesita para armarse. */
export const siteInfoSchema = z.object({
  /** WhatsApp de consultas (solo dígitos, con código de país). null = sin botón. */
  whatsappNumber: z.string().nullable(),
  /** null si las coins no se cobran por transferencia. */
  transfer: transferDetailsSchema.nullable(),
  /** El fotógrafo del sitio (el único que sube fotos). null hasta que se active su perfil. */
  photographerHandle: z.string().nullable(),
  /** true si cualquier cuenta puede activar un perfil de fotógrafo (CREATOR_SIGNUP=open). */
  creatorSignupOpen: z.boolean(),
});
export type SiteInfo = z.infer<typeof siteInfoSchema>;
