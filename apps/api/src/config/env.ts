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
    /** Cada cuántos minutos corre la limpieza periódica dentro de la API (0 = usar un cron). */
    MAINTENANCE_INTERVAL_MINUTES: z.coerce.number().int().min(0).max(1440).default(60),
    /** Multiplica los rate limits. Solo para CI y pruebas e2e: en producción tiene que ser 1. */
    RATE_LIMIT_SCALE: z.coerce.number().int().min(1).max(1000).default(1),

    // --- Monitoreo (opcional) ---
    /** DSN de Sentry (o de GlitchTip, que es compatible). Vacío = no se reportan errores. */
    SENTRY_DSN: httpUrl.optional(),
    /** Nombre del entorno en Sentry (p. ej. "produccion" o "staging"). Por defecto NODE_ENV. */
    SENTRY_ENVIRONMENT: z.string().trim().min(1).max(64).optional(),
    /** Versión desplegada (el commit). La imagen de Docker la completa sola. */
    APP_RELEASE: z.string().trim().min(1).max(100).optional(),
    /**
     * Carpeta con los source maps de la web (privados). Con ella, los errores del navegador se
     * reportan con el código original. La imagen de Docker la completa sola.
     */
    WEB_SOURCEMAPS_DIR: z.string().trim().min(1).optional(),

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

    // --- CDN para vistas previas (opcional) ---
    /**
     * Bucket PÚBLICO aparte (mismo S3/R2 y mismas credenciales) donde se copian SOLO las
     * vistas previas y miniaturas protegidas de las fotos de pago. Nunca originales ni
     * miniaturas limpias. Vacío = no hay CDN: todo se sirve con URLs firmadas como siempre.
     */
    CDN_PREVIEWS_BUCKET: z.string().min(1).optional(),
    /**
     * Dirección pública de ese bucket (dominio del CDN), p. ej. https://vistas.ejemplo.com.
     * Sin esta variable (pero con el bucket) el CDN queda "vaciándose": no se publica nada
     * nuevo y el mantenimiento borra las copias que haya. Así se apaga sin dejar restos.
     */
    CDN_PREVIEWS_PUBLIC_URL: httpUrl.transform((url) => url.replace(/\/+$/, '')).optional(),
    /** Cuánto puede guardar el CDN y el navegador cada vista previa (segundos). */
    CDN_PREVIEWS_MAX_AGE_SECONDS: z.coerce.number().int().min(60).max(86_400).default(3600),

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
    /** Horas que puede quedar una compra PENDING antes de darla por abandonada. */
    PENDING_PURCHASE_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(24),
    /**
     * Pasarela de pago: mock (prueba, solo desarrollo), stripe, mercadopago o transfer
     * (transferencia bancaria: el cliente transfiere y un admin aprueba la carga a mano).
     */
    PAYMENT_PROVIDER: z.enum(['mock', 'stripe', 'mercadopago', 'transfer']).default('mock'),
    /**
     * Quién puede activar un perfil de fotógrafo (y subir fotos). "admin": solo los admins
     * (el sitio es de un único fotógrafo). "open": cualquier usuario con email confirmado.
     */
    CREATOR_SIGNUP: z.enum(['admin', 'open']).default('admin'),
    // --- Datos de transferencia (PAYMENT_PROVIDER=transfer). Se muestran al cliente. ---
    TRANSFER_ALIAS: z.string().trim().max(60).optional(),
    TRANSFER_CBU: z
      .string()
      .trim()
      .regex(/^\d{22}$/, 'El CBU/CVU tiene 22 dígitos')
      .optional(),
    TRANSFER_HOLDER: z.string().trim().max(120).optional(),
    TRANSFER_BANK: z.string().trim().max(80).optional(),
    TRANSFER_CUIT: z.string().trim().max(20).optional(),
    /**
     * WhatsApp de consultas, con código de país y sin "+" ni espacios (p. ej. 5491122334455).
     * Si no está, la web no muestra el botón.
     */
    WHATSAPP_NUMBER: z
      .string()
      .trim()
      .regex(/^\d{8,15}$/, 'Solo dígitos, con código de país (p. ej. 5491122334455)')
      .optional(),
    /**
     * Base pública de la API para los avisos de pago (sin `/api`). Por defecto APP_URL
     * (web y API en el mismo dominio). En desarrollo, la URL de un túnel (ngrok, cloudflared).
     */
    PAYMENT_WEBHOOK_BASE_URL: httpUrl.transform((url) => url.replace(/\/+$/, '')).optional(),
    /** Secreto con el que se firman los webhooks de la pasarela de prueba. */
    MOCK_PAYMENT_WEBHOOK_SECRET: z.string().min(32, 'Debe tener al menos 32 caracteres').optional(),
    STRIPE_SECRET_KEY: z
      .string()
      .regex(/^(sk|rk)_(test|live)_\w+$/, 'Tiene que empezar con sk_test_ o sk_live_')
      .optional(),
    STRIPE_WEBHOOK_SECRET: z
      .string()
      .regex(/^whsec_\w+$/, 'Tiene que empezar con whsec_')
      .optional(),
    MERCADOPAGO_ACCESS_TOKEN: z
      .string()
      .regex(/^(TEST|APP_USR)-[\w-]+$/, 'Tiene que empezar con TEST- o APP_USR-')
      .optional(),
    /** "Clave secreta" de la sección Webhooks de la aplicación de Mercado Pago. */
    MERCADOPAGO_WEBHOOK_SECRET: z.string().min(16, 'Debe tener al menos 16 caracteres').optional(),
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
  .refine((env) => !env.CDN_PREVIEWS_BUCKET || env.STORAGE_DRIVER === 's3', {
    path: ['CDN_PREVIEWS_BUCKET'],
    error: 'El CDN de vistas previas necesita STORAGE_DRIVER=s3',
  })
  .refine((env) => !env.CDN_PREVIEWS_BUCKET || env.CDN_PREVIEWS_BUCKET !== env.S3_BUCKET, {
    path: ['CDN_PREVIEWS_BUCKET'],
    error: 'El bucket del CDN tiene que ser OTRO: el de los originales nunca puede ser público',
  })
  .refine((env) => !env.CDN_PREVIEWS_PUBLIC_URL || env.CDN_PREVIEWS_BUCKET, {
    path: ['CDN_PREVIEWS_PUBLIC_URL'],
    error: 'CDN_PREVIEWS_PUBLIC_URL necesita CDN_PREVIEWS_BUCKET',
  })
  .refine(
    (env) =>
      env.NODE_ENV !== 'production' ||
      !env.CDN_PREVIEWS_PUBLIC_URL ||
      env.CDN_PREVIEWS_PUBLIC_URL.startsWith('https://'),
    { path: ['CDN_PREVIEWS_PUBLIC_URL'], error: 'En producción el CDN tiene que usar HTTPS' },
  )
  .refine(
    (env) => env.PAYMENT_PROVIDER !== 'transfer' || Boolean(env.TRANSFER_ALIAS ?? env.TRANSFER_CBU),
    {
      path: ['PAYMENT_PROVIDER'],
      error: 'Con PAYMENT_PROVIDER=transfer hace falta TRANSFER_ALIAS o TRANSFER_CBU',
    },
  )
  .refine((env) => env.PAYMENT_PROVIDER !== 'mock' || env.MOCK_PAYMENT_WEBHOOK_SECRET, {
    path: ['MOCK_PAYMENT_WEBHOOK_SECRET'],
    error: 'Con PAYMENT_PROVIDER=mock hace falta MOCK_PAYMENT_WEBHOOK_SECRET',
  })
  .refine(
    (env) =>
      env.PAYMENT_PROVIDER !== 'stripe' ||
      Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET),
    {
      path: ['PAYMENT_PROVIDER'],
      error: 'Con PAYMENT_PROVIDER=stripe hacen falta STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET',
    },
  )
  .refine(
    (env) =>
      env.PAYMENT_PROVIDER !== 'mercadopago' ||
      Boolean(env.MERCADOPAGO_ACCESS_TOKEN && env.MERCADOPAGO_WEBHOOK_SECRET),
    {
      path: ['PAYMENT_PROVIDER'],
      error:
        'Con PAYMENT_PROVIDER=mercadopago hacen falta MERCADOPAGO_ACCESS_TOKEN y MERCADOPAGO_WEBHOOK_SECRET',
    },
  )
  .refine((env) => env.NODE_ENV !== 'production' || env.PAYMENT_PROVIDER !== 'mock', {
    path: ['PAYMENT_PROVIDER'],
    error: 'En producción no se puede usar la pasarela de prueba (mock)',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.RATE_LIMIT_SCALE === 1, {
    path: ['RATE_LIMIT_SCALE'],
    error: 'En producción los rate limits no se pueden aflojar (RATE_LIMIT_SCALE=1)',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.MAIL_TRANSPORT === 'smtp', {
    path: ['MAIL_TRANSPORT'],
    error: 'En producción los emails tienen que enviarse por SMTP',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.APP_URL.startsWith('https://'), {
    path: ['APP_URL'],
    error: 'En producción la web tiene que usar HTTPS',
  })
  .refine(
    (env) =>
      env.NODE_ENV !== 'production' ||
      !env.PAYMENT_WEBHOOK_BASE_URL ||
      env.PAYMENT_WEBHOOK_BASE_URL.startsWith('https://'),
    { path: ['PAYMENT_WEBHOOK_BASE_URL'], error: 'En producción los avisos de pago van por HTTPS' },
  );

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
