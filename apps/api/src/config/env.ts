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

/** La pasarela de prueba: necesita su secreto y está prohibida en producción. */
const isMockPayments = (provider: string) => provider === 'mock';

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

    // --- Almacenamiento de imágenes ---
    /** s3 = Cloudflare R2 / MinIO / S3. local = disco (solo desarrollo y tests). */
    STORAGE_DRIVER: z.enum(['s3', 'local']).default('s3'),
    STORAGE_LOCAL_DIR: z.string().min(1).default('.storage'),
    S3_ENDPOINT: httpUrl.optional(),
    S3_REGION: z.string().min(1).default('auto'),
    S3_BUCKET: z.string().min(1).optional(),
    S3_ACCESS_KEY_ID: z.string().min(1).optional(),
    S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    /** true para MinIO; false para R2 y S3. */
    S3_FORCE_PATH_STYLE: z.stringbool().default(false),
    /** Vida de las URLs firmadas, entre 2 y 5 minutos. */
    ORIGINAL_URL_TTL_SECONDS: z.coerce.number().int().min(120).max(300).default(120),
    PREVIEW_URL_TTL_SECONDS: z.coerce.number().int().min(120).max(300).default(300),

    // --- Imágenes (valores a confirmar con el cliente) ---
    MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(100).default(15),
    /** Límite de píxeles: protege contra "bombas de descompresión". */
    MAX_IMAGE_PIXELS: z.coerce.number().int().min(1_000_000).default(50_000_000),
    PRICE_MIN_COINS: z.coerce.number().int().min(1).default(1),
    PRICE_MAX_COINS: z.coerce.number().int().min(1).max(1_000_000).default(10_000),
    /** Cómo se ve la vista previa de una imagen de pago. */
    PREVIEW_STYLE: z.enum(['watermark', 'blur']).default('watermark'),

    // --- Coins y pagos (valores a confirmar con el cliente) ---
    /** Comisión de la plataforma en cada desbloqueo, en % entero (0 a 100). */
    PLATFORM_FEE_PERCENT: z.coerce.number().int().min(0).max(100).default(20),
    /** Pasarela de pago. Por ahora solo la de prueba; Mercado Pago o Stripe llegan en la etapa 5. */
    PAYMENT_PROVIDER: z.enum(['mock']).default('mock'),
    /** Secreto con el que se firman los webhooks de la pasarela de prueba. */
    MOCK_PAYMENT_WEBHOOK_SECRET: z.string().min(32, 'Debe tener al menos 32 caracteres').optional(),
  })
  .refine((env) => env.PRICE_MIN_COINS <= env.PRICE_MAX_COINS, {
    path: ['PRICE_MAX_COINS'],
    error: 'PRICE_MAX_COINS tiene que ser mayor o igual que PRICE_MIN_COINS',
  })
  .refine(
    (env) =>
      env.STORAGE_DRIVER !== 's3' ||
      Boolean(env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY),
    {
      path: ['STORAGE_DRIVER'],
      error:
        'Con STORAGE_DRIVER=s3 hacen falta S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID y S3_SECRET_ACCESS_KEY',
    },
  )
  .refine((env) => env.NODE_ENV !== 'production' || env.STORAGE_DRIVER === 's3', {
    path: ['STORAGE_DRIVER'],
    error: 'En producción las imágenes tienen que ir a R2/S3',
  })
  .refine((env) => !isMockPayments(env.PAYMENT_PROVIDER) || env.MOCK_PAYMENT_WEBHOOK_SECRET, {
    path: ['MOCK_PAYMENT_WEBHOOK_SECRET'],
    error: 'Con PAYMENT_PROVIDER=mock hace falta MOCK_PAYMENT_WEBHOOK_SECRET',
  })
  .refine((env) => env.NODE_ENV !== 'production' || !isMockPayments(env.PAYMENT_PROVIDER), {
    path: ['PAYMENT_PROVIDER'],
    error: 'En producción no se puede usar la pasarela de prueba (mock)',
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
  // Una variable vacía (`S3_BUCKET=` en el .env) cuenta como "no definida".
  const defined = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const result = envSchema.safeParse(defined);
  if (!result.success) {
    throw new Error(`Variables de entorno inválidas:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
