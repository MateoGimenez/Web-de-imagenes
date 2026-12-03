import { z } from 'zod';
import { USER_ROLES } from '../constants.js';
import { creatorDisplayNameSchema } from './creators.js';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Email normalizado: sin espacios y en minúsculas (la base exige minúsculas). */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'El email es demasiado largo')
  .pipe(z.email('Email inválido'));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres`)
  .max(PASSWORD_MAX_LENGTH, `La contraseña puede tener hasta ${PASSWORD_MAX_LENGTH} caracteres`);

/** Token de un solo uso recibido por email (base64url de 32 bytes = 43 caracteres). */
export const emailTokenSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{43}$/, 'Enlace inválido');

export const registerInputSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerInputSchema>;

export const loginInputSchema = z.object({
  email: emailSchema,
  // En el login no se valida el largo mínimo: solo se compara contra el hash.
  password: z
    .string()
    .min(1, 'Ingresá tu contraseña')
    .max(PASSWORD_MAX_LENGTH, `Máximo ${String(PASSWORD_MAX_LENGTH)} caracteres`),
});
export type LoginInput = z.infer<typeof loginInputSchema>;

export const verifyEmailInputSchema = z.object({ token: emailTokenSchema });
export type VerifyEmailInput = z.infer<typeof verifyEmailInputSchema>;

export const forgotPasswordInputSchema = z.object({ email: emailSchema });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordInputSchema>;

export const resetPasswordInputSchema = z.object({
  token: emailTokenSchema,
  password: passwordSchema,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordInputSchema>;

/** Cambio de contraseña con la sesión iniciada: pide la actual. */
export const changePasswordInputSchema = z
  .object({
    currentPassword: z.string().min(1, 'Ingresá tu contraseña actual').max(PASSWORD_MAX_LENGTH),
    newPassword: passwordSchema,
  })
  .refine((input) => input.currentPassword !== input.newPassword, {
    path: ['newPassword'],
    error: 'La contraseña nueva tiene que ser distinta de la actual',
  });
export type ChangePasswordInput = z.infer<typeof changePasswordInputSchema>;

/** Una sesión abierta (un navegador o dispositivo), para la lista de "Mi cuenta". */
export const sessionInfoSchema = z.object({
  id: z.uuid(),
  /** User-Agent del navegador que inició la sesión (la web lo resume: "Chrome en Android"). */
  userAgent: z.string().nullable(),
  createdAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  /** La sesión desde la que se hace el pedido. */
  current: z.boolean(),
});
export type SessionInfo = z.infer<typeof sessionInfoSchema>;

export const sessionListResponseSchema = z.object({ items: z.array(sessionInfoSchema) });
export type SessionListResponse = z.infer<typeof sessionListResponseSchema>;

/** Respuesta de "cerrar las otras sesiones": cuántas se cerraron. */
export const revokeSessionsResponseSchema = z.object({ revoked: z.number().int().min(0) });
export type RevokeSessionsResponse = z.infer<typeof revokeSessionsResponseSchema>;

/** Handle público del creador: igual que el CHECK de la base. */
export const creatorHandleSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9_-]{3,30}$/,
    'Entre 3 y 30 caracteres: letras minúsculas, números, guion o guion bajo',
  );

export const activateCreatorInputSchema = z.object({
  handle: creatorHandleSchema,
  displayName: creatorDisplayNameSchema,
});
export type ActivateCreatorInput = z.infer<typeof activateCreatorInputSchema>;

/** Usuario tal como lo ve el propio usuario. Nunca incluye el hash de la contraseña. */
export const sessionUserSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  role: z.enum(USER_ROLES),
  emailVerified: z.boolean(),
  creatorHandle: z.string().nullable(),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

export const meResponseSchema = z.object({ user: sessionUserSchema.nullable() });
export type MeResponse = z.infer<typeof meResponseSchema>;

export const csrfResponseSchema = z.object({ csrfToken: z.string().min(1) });
export type CsrfResponse = z.infer<typeof csrfResponseSchema>;

export const messageResponseSchema = z.object({ message: z.string() });
export type MessageResponse = z.infer<typeof messageResponseSchema>;

/** Formato de error común de la API. */
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;
