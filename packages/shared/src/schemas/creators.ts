import { z } from 'zod';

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
  avatarUrl: z.string().nullable(),
  coverUrl: z.string().nullable(),
  imageCount: z.number().int(),
});
export type PublicCreator = z.infer<typeof publicCreatorSchema>;

export const publicCreatorResponseSchema = z.object({ creator: publicCreatorSchema });
