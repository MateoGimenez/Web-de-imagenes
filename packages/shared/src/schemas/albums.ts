import { z } from 'zod';
import { priceCentsSchema } from './pricing.js';
import { safeUrlSchema } from './urls.js';

/** Slug de la URL pública del álbum (/eventos/:slug). */
export const albumSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'El enlace tiene que tener al menos 2 caracteres')
  .max(80, 'El enlace puede tener hasta 80 caracteres')
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Usá solo minúsculas, números y guiones (sin espacios)');

export const albumTitleSchema = z
  .string()
  .trim()
  .min(1, 'Poné un nombre')
  .max(120, 'El nombre puede tener hasta 120 caracteres');

const albumDescriptionSchema = z
  .string()
  .trim()
  .max(2000, 'La descripción puede tener hasta 2000 caracteres');

/** Fecha del evento, sin hora: AAAA-MM-DD. */
export const eventDateSchema = z.iso.date({ error: 'Fecha inválida' });

/** Álbum tal como se ve en público. */
export const publicAlbumSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  eventDate: z.string().nullable(),
  /** Miniatura de portada (protegida si la foto es de pago). null si el álbum está vacío. */
  coverUrl: safeUrlSchema.nullable(),
  imageCount: z.number().int().nonnegative(),
  creatorHandle: z.string(),
  /** Precio de cada foto del evento en centavos (algunas pueden tener precio propio). null = sin precio. */
  priceCents: z.number().int().positive().nullable(),
  currency: z.string().length(3),
});
export type PublicAlbum = z.infer<typeof publicAlbumSchema>;

/** Álbum visto por su fotógrafo: agrega visibilidad y la portada elegida. */
export const creatorAlbumSchema = publicAlbumSchema.extend({
  isVisible: z.boolean(),
  coverImageId: z.uuid().nullable(),
});
export type CreatorAlbum = z.infer<typeof creatorAlbumSchema>;

export const albumListSchema = z.object({ items: z.array(publicAlbumSchema) });
export type AlbumList = z.infer<typeof albumListSchema>;
export const albumResponseSchema = z.object({ album: publicAlbumSchema });
export const creatorAlbumListSchema = z.object({ items: z.array(creatorAlbumSchema) });
export type CreatorAlbumList = z.infer<typeof creatorAlbumListSchema>;
export const creatorAlbumResponseSchema = z.object({ album: creatorAlbumSchema });

export const createAlbumInputSchema = z
  .object({
    title: albumTitleSchema,
    /** Si no viene, se arma a partir del nombre. */
    slug: albumSlugSchema.optional(),
    description: albumDescriptionSchema.optional(),
    eventDate: eventDateSchema.optional(),
    /** Precio por foto en centavos. */
    priceCents: priceCentsSchema.optional(),
  })
  .strict();
export type CreateAlbumInput = z.infer<typeof createAlbumInputSchema>;

export const updateAlbumInputSchema = z
  .object({
    title: albumTitleSchema.optional(),
    slug: albumSlugSchema.optional(),
    description: albumDescriptionSchema.nullable().optional(),
    eventDate: eventDateSchema.nullable().optional(),
    coverImageId: z.uuid().nullable().optional(),
    isVisible: z.boolean().optional(),
    /** Precio por foto en centavos (null = sin precio: sus fotos de pago necesitan precio propio). */
    priceCents: priceCentsSchema.nullable().optional(),
  })
  .strict();
export type UpdateAlbumInput = z.infer<typeof updateAlbumInputSchema>;

/** Arma un slug a partir de un texto: "Final Sub-15 — Club Atlético" → "final-sub-15-club-atletico". */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}
