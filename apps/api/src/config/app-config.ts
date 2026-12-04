import type { MaintenanceConfig } from '../modules/maintenance/maintenance.service.js';
import type { Env } from './env.js';

/** Límite de pedidos para una ventana de tiempo. */
export interface RateLimitRule {
  windowMs: number;
  limit: number;
}

export interface RateLimitConfig {
  /** Intentos de login por IP. */
  loginPerIp: RateLimitRule;
  /** Intentos FALLIDOS de login por email (frena ataques a una cuenta desde muchas IPs). */
  loginFailuresPerEmail: RateLimitRule;
  registerPerIp: RateLimitRule;
  /** Pedidos de "olvidé mi contraseña" por IP. */
  passwordResetPerIp: RateLimitRule;
  /** Uso de tokens de email (verificar / restablecer) por IP: evita adivinar tokens. */
  emailTokenPerIp: RateLimitRule;
  /** Intentos FALLIDOS de cambiar la contraseña (contraseña actual incorrecta) por usuario. */
  changePasswordFailuresPerUser: RateLimitRule;
  /** Reenvíos del email de verificación por usuario. */
  resendVerificationPerUser: RateLimitRule;
  /** Pedidos de URL firmada del original, por usuario (o IP si es visitante). */
  originalUrlPerUser: RateLimitRule;
  /** Subidas de imágenes por creador. */
  uploadPerUser: RateLimitRule;
  /** Desbloqueos de imágenes por usuario. */
  unlockPerUser: RateLimitRule;
  /** Compras de coins iniciadas por usuario. */
  purchasePerUser: RateLimitRule;
  /** Denuncias de fotos por usuario. */
  reportPerUser: RateLimitRule;
  /** Webhooks de pago con firma inválida (los válidos nunca se frenan). */
  webhookFailuresPerIp: RateLimitRule;
  /** Errores del navegador reportados por IP (frena que alguien llene el panel de basura). */
  clientErrorsPerIp: RateLimitRule;
}

export interface ImagesConfig {
  maxUploadBytes: number;
  maxImagePixels: number;
  priceMinCoins: number;
  priceMaxCoins: number;
  originalUrlTtlSeconds: number;
  previewUrlTtlSeconds: number;
  previewStyle: 'watermark' | 'blur';
}

export interface CoinsConfig {
  /** % entero de cada desbloqueo que se queda la plataforma (PENDIENTE de definir con el cliente). */
  platformFeePercent: number;
}

/** Pasarela de pago elegida y sus credenciales. */
export type PaymentsConfig = {
  /** Base pública de la API para los avisos de pago (sin `/api`). */
  webhookBaseUrl: string;
  /** Antigüedad máxima aceptada de un webhook firmado (frena reenvíos viejos). */
  webhookToleranceSeconds: number;
} & (
  | { provider: 'mock'; webhookSecret: string }
  | { provider: 'stripe'; secretKey: string; webhookSecret: string }
  | { provider: 'mercadopago'; accessToken: string; webhookSecret: string }
  | { provider: 'transfer' }
);

/** Datos bancarios que ve el cliente al pagar por transferencia. */
export interface TransferDetails {
  alias: string | null;
  cbu: string | null;
  holder: string | null;
  bank: string | null;
  cuit: string | null;
}

/** Datos públicos del sitio (los pide la web en /api/site). */
export interface SiteConfig {
  whatsappNumber: string | null;
  /** null si no se cobra por transferencia. */
  transfer: TransferDetails | null;
}

/** Configuración ya interpretada que usa la app. Se arma desde el entorno. */
export interface AppConfig {
  isProduction: boolean;
  webOrigins: readonly string[];
  appUrl: string;
  trustProxy: number;
  sessionSecret: string;
  sessionTtlMs: number;
  emailVerificationTtlMs: number;
  passwordResetTtlMs: number;
  rateLimits: RateLimitConfig;
  images: ImagesConfig;
  coins: CoinsConfig;
  payments: PaymentsConfig;
  /** Quién puede activar un perfil de fotógrafo: solo admins o cualquiera. */
  creatorSignup: 'admin' | 'open';
  site: SiteConfig;
  maintenance: MaintenanceConfig;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const DEFAULT_RATE_LIMITS: RateLimitConfig = {
  loginPerIp: { windowMs: 15 * MINUTE, limit: 20 },
  loginFailuresPerEmail: { windowMs: 15 * MINUTE, limit: 5 },
  registerPerIp: { windowMs: HOUR, limit: 5 },
  passwordResetPerIp: { windowMs: 15 * MINUTE, limit: 5 },
  emailTokenPerIp: { windowMs: 15 * MINUTE, limit: 10 },
  resendVerificationPerUser: { windowMs: HOUR, limit: 3 },
  changePasswordFailuresPerUser: { windowMs: 15 * MINUTE, limit: 5 },
  originalUrlPerUser: { windowMs: MINUTE, limit: 30 },
  uploadPerUser: { windowMs: HOUR, limit: 60 },
  unlockPerUser: { windowMs: MINUTE, limit: 30 },
  purchasePerUser: { windowMs: HOUR, limit: 20 },
  reportPerUser: { windowMs: HOUR, limit: 10 },
  webhookFailuresPerIp: { windowMs: 15 * MINUTE, limit: 30 },
  clientErrorsPerIp: { windowMs: 15 * MINUTE, limit: 20 },
};

/** Multiplica todos los límites (para pruebas automáticas que crean muchas cuentas). */
export function scaleRateLimits(rules: RateLimitConfig, scale: number): RateLimitConfig {
  const scaled = { ...rules };
  for (const name of Object.keys(rules) as (keyof RateLimitConfig)[]) {
    scaled[name] = { windowMs: rules[name].windowMs, limit: rules[name].limit * scale };
  }
  return scaled;
}

export function buildAppConfig(env: Env): AppConfig {
  return {
    isProduction: env.NODE_ENV === 'production',
    webOrigins: env.WEB_ORIGINS,
    appUrl: env.APP_URL,
    trustProxy: env.TRUST_PROXY,
    sessionSecret: env.SESSION_SECRET,
    sessionTtlMs: env.SESSION_TTL_DAYS * DAY,
    emailVerificationTtlMs: DAY,
    passwordResetTtlMs: HOUR,
    rateLimits: scaleRateLimits(DEFAULT_RATE_LIMITS, env.RATE_LIMIT_SCALE),
    images: {
      maxUploadBytes: env.MAX_UPLOAD_MB * 1024 * 1024,
      maxImagePixels: env.MAX_IMAGE_PIXELS,
      priceMinCoins: env.PRICE_MIN_COINS,
      priceMaxCoins: env.PRICE_MAX_COINS,
      originalUrlTtlSeconds: env.ORIGINAL_URL_TTL_SECONDS,
      previewUrlTtlSeconds: env.PREVIEW_URL_TTL_SECONDS,
      previewStyle: env.PREVIEW_STYLE,
    },
    coins: { platformFeePercent: env.PLATFORM_FEE_PERCENT },
    payments: buildPaymentsConfig(env),
    creatorSignup: env.CREATOR_SIGNUP,
    site: {
      whatsappNumber: env.WHATSAPP_NUMBER ?? null,
      transfer:
        env.PAYMENT_PROVIDER === 'transfer'
          ? {
              alias: env.TRANSFER_ALIAS ?? null,
              cbu: env.TRANSFER_CBU ?? null,
              holder: env.TRANSFER_HOLDER ?? null,
              bank: env.TRANSFER_BANK ?? null,
              cuit: env.TRANSFER_CUIT ?? null,
            }
          : null,
    },
    maintenance: {
      intervalMinutes: env.MAINTENANCE_INTERVAL_MINUTES,
      pendingPurchaseTtlMs: env.PENDING_PURCHASE_TTL_HOURS * HOUR,
    },
  };
}

/** loadEnv ya validó que estén las credenciales de la pasarela elegida. */
function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(`Falta ${name}`);
  return value;
}

function buildPaymentsConfig(env: Env): PaymentsConfig {
  const common = {
    webhookBaseUrl: env.PAYMENT_WEBHOOK_BASE_URL ?? env.APP_URL,
    webhookToleranceSeconds: 5 * 60,
  };
  switch (env.PAYMENT_PROVIDER) {
    case 'mock':
      return {
        ...common,
        provider: 'mock',
        webhookSecret: required(env.MOCK_PAYMENT_WEBHOOK_SECRET, 'MOCK_PAYMENT_WEBHOOK_SECRET'),
      };
    case 'stripe':
      return {
        ...common,
        provider: 'stripe',
        secretKey: required(env.STRIPE_SECRET_KEY, 'STRIPE_SECRET_KEY'),
        webhookSecret: required(env.STRIPE_WEBHOOK_SECRET, 'STRIPE_WEBHOOK_SECRET'),
      };
    case 'mercadopago':
      return {
        ...common,
        provider: 'mercadopago',
        accessToken: required(env.MERCADOPAGO_ACCESS_TOKEN, 'MERCADOPAGO_ACCESS_TOKEN'),
        webhookSecret: required(env.MERCADOPAGO_WEBHOOK_SECRET, 'MERCADOPAGO_WEBHOOK_SECRET'),
      };
    case 'transfer':
      return { ...common, provider: 'transfer' };
  }
}
