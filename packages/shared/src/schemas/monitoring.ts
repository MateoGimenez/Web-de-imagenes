import { z } from 'zod';

/** De dónde salió un error del navegador. */
export const clientErrorKinds = ['error', 'unhandledrejection', 'render'] as const;

/**
 * Error del navegador que la web reporta a la API (POST /api/client-errors).
 * Solo la ruta de la página, sin query ni hash: ahí pueden viajar tokens.
 */
export const clientErrorReportSchema = z.object({
  kind: z.enum(clientErrorKinds),
  message: z.string().trim().min(1).max(500),
  stack: z.string().max(4000).optional(),
  path: z
    .string()
    .max(300)
    .regex(/^\/[^?#\s]*$/, 'Solo la ruta, sin query'),
});
export type ClientErrorReport = z.infer<typeof clientErrorReportSchema>;
