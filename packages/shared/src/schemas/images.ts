import { z } from 'zod';
import { priceCentsSchema } from './pricing.js';
import { safeUrlSchema } from './urls.js';
import { IMAGE_STATUSES } from '../constants.js';

export const imageTitleSchema = z
  .string()
  .trim()
  .min(1, 'Poné un título')
  .max(120, 'El título puede tener hasta 120 caracteres');

export const imageDescriptionSchema = z
  .string()
  .trim()
  .max(2000, 'La descripción puede tener hasta 2000 caracteres');

/**
 * Campos que acompañan a la subida (multipart: todo llega como texto).
 * Si la imagen es gratis, el precio se ignora. Una foto de pago sin `priceCents` usa el precio
 * de su evento (si el evento no tiene precio, la API responde 400 PRICE_REQUIRED).
 */
export const createImageFieldsSchema = z
  .object({
    title: imageTitleSchema,
    description: imageDescriptionSchema.optional(),
    /** Álbum (evento) al que va la foto. Vacío = sin álbum. */
    albumId: z
      .union([z.literal(''), z.uuid()])
      .optional()
      .transform((value) => (value === '' ? undefined : value)),
    isPaid: z.stringbool().default(false),
    /** Precio propio de esta foto en centavos. Vacío = el precio del evento. */
    priceCents: z
      .union([z.literal(''), z.coerce.number()])
      .optional()
      .transform((value) => (value === '' ? undefined : value))
      .pipe(priceCentsSchema.optional()),
  })
  .transform(({ isPaid, priceCents, description, ...rest }) => ({
    ...rest,
    description: description === '' ? undefined : description,
    isPaid,
    priceCents: isPaid ? priceCents : undefined,
  }));
export type CreateImageFields = z.output<typeof createImageFieldsSchema>;

/** Edición de una imagen (JSON). Todo es opcional; solo se cambia lo que viene. */
export const updateImageInputSchema = z
  .object({
    title: imageTitleSchema.optional(),
    description: imageDescriptionSchema.nullable().optional(),
    isPaid: z.boolean().optional(),
    /** Precio propio en centavos; null = volver al precio del evento. */
    priceCents: priceCentsSchema.nullable().optional(),
    status: z.enum(['PUBLISHED', 'HIDDEN']).optional(),
    /** Mover a otro álbum (null = sacarla del álbum). */
    albumId: z.uuid().nullable().optional(),
  })
  .strict();
export type UpdateImageInput = z.infer<typeof updateImageInputSchema>;

/**
 * Qué puede hacer quien mira la imagen con el original:
 * free = gratis, owner = es su creador, unlocked = la desbloqueó, locked = tiene que pagar.
 */
export const IMAGE_ACCESS = ['free', 'owner', 'unlocked', 'locked'] as const;
export type ImageAccess = (typeof IMAGE_ACCESS)[number];

/** Imagen tal como se muestra en público. NUNCA incluye datos del original. */
export const publicImageSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  isPaid: z.boolean(),
  /** Precio que se cobra hoy (el propio de la foto o el de su evento). null si es gratis. */
  priceCents: z.number().int().positive().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  thumbUrl: safeUrlSchema,
  previewUrl: safeUrlSchema,
  createdAt: z.iso.datetime(),
  creatorHandle: z.string(),
  albumId: z.uuid().nullable(),
  access: z.enum(IMAGE_ACCESS),
});
export type PublicImage = z.infer<typeof publicImageSchema>;

/** Imagen vista por su creador: agrega estado, tamaño y cantidad de desbloqueos. */
export const creatorImageSchema = publicImageSchema.extend({
  status: z.enum(IMAGE_STATUSES),
  sizeBytes: z.number().int(),
  unlockCount: z.number().int(),
  /** Precio propio de la foto (null = usa el del evento). */
  customPriceCents: z.number().int().positive().nullable(),
});
export type CreatorImage = z.infer<typeof creatorImageSchema>;

export const imagePageSchema = z.object({
  items: z.array(publicImageSchema),
  nextCursor: z.string().nullable(),
});
export type ImagePage = z.infer<typeof imagePageSchema>;

export const creatorImageListSchema = z.object({ items: z.array(creatorImageSchema) });
export type CreatorImageList = z.infer<typeof creatorImageListSchema>;

export const imageResponseSchema = z.object({ image: publicImageSchema });
export const creatorImageResponseSchema = z.object({ image: creatorImageSchema });

export const signedUrlResponseSchema = z.object({
  url: safeUrlSchema,
  expiresAt: z.iso.datetime(),
});
export type SignedUrlResponse = z.infer<typeof signedUrlResponseSchema>;

export const imageListQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(60).default(24),
});
export type ImageListQuery = z.infer<typeof imageListQuerySchema>;

/** Una imagen que el usuario desbloqueó ("Mis fotos"). */
export const unlockedImageSchema = z.object({
  unlockId: z.uuid(),
  unlockedAt: z.iso.datetime(),
  /** Lo que pagó por esta foto, en centavos (puede ser distinto del precio actual). */
  paidCents: z.number().int().nonnegative(),
  currency: z.string().length(3),
  orderId: z.uuid().nullable(),
  /** Evento de la foto (aunque hoy esté oculto), para agrupar "Mis fotos". null si no tiene. */
  album: z
    .object({
      slug: z.string(),
      title: z.string(),
      eventDate: z.string().nullable(),
      /** false si el evento está oculto (o su fotógrafo suspendido): no se puede abrir. */
      isPublic: z.boolean(),
    })
    .nullable(),
  image: publicImageSchema,
});
export type UnlockedImage = z.infer<typeof unlockedImageSchema>;

export const unlockedImagePageSchema = z.object({
  items: z.array(unlockedImageSchema),
  nextCursor: z.string().nullable(),
});
export type UnlockedImagePage = z.infer<typeof unlockedImagePageSchema>;
