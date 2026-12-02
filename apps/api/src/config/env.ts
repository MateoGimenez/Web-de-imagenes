import { z } from 'zod';

const LOG_LEVELS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent'] as const;

/** Lista separada por comas → array de URLs válidas. */
const originListSchema = z
  .string()
  .transform((value) =>
    value
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0),
  )
  .pipe(z.array(z.url({ protocol: /^https?$/ })).min(1));

const httpUrl = z.url({ protocol: /^https?$/ });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    WEB_ORIGINS: originListSchema,
    /** URL pública de la web: se usa para armar los enlaces de los emails. */
    APP_URL: httpUrl.transform((url) => url.replace(/\/+$/, '')),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    /** Cantidad de proxies delante de la API (0 = ninguno). Necesario para leer bien la IP. */
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),

    // --- Sesión ---
    /** Secreto para firmar los tokens CSRF. Mínimo 32 caracteres aleatorios. */
    SESSION_SECRET: z.string().min(32, 'Debe tener al menos 32 caracteres'),
    SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),

    // --- Email ---
    /** smtp = envío real (Mailpit en desarrollo). console = solo se loguea (sin Docker). */
    MAIL_TRANSPORT: z.enum(['smtp', 'console']).default('smtp'),
    MAIL_FROM: z.string().min(3).default('Web de imágenes <no-reply@localhost>'),
    SMTP_HOST: z.string().min(1).default('localhost'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
    SMTP_SECURE: z.stringbool().default(false),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.MAIL_TRANSPORT === 'smtp', {
    path: ['MAIL_TRANSPORT'],
    error: 'En producción los emails tienen que enviarse por SMTP',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.APP_URL.startsWith('https://'), {
    path: ['APP_URL'],
    error: 'En producción la web tiene que usar HTTPS',
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Valida las variables de entorno al arrancar.
 * Si falta algo o es inválido, la API no arranca (mejor fallar temprano que a mitad de un pago).
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Variables de entorno inválidas:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
