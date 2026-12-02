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
  /** Reenvíos del email de verificación por usuario. */
  resendVerificationPerUser: RateLimitRule;
  /** Pedidos de URL firmada del original, por usuario (o IP si es visitante). */
  originalUrlPerUser: RateLimitRule;
  /** Subidas de imágenes por creador. */
  uploadPerUser: RateLimitRule;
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
  originalUrlPerUser: { windowMs: MINUTE, limit: 30 },
  uploadPerUser: { windowMs: HOUR, limit: 60 },
};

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
    rateLimits: DEFAULT_RATE_LIMITS,
    images: {
      maxUploadBytes: env.MAX_UPLOAD_MB * 1024 * 1024,
      maxImagePixels: env.MAX_IMAGE_PIXELS,
      priceMinCoins: env.PRICE_MIN_COINS,
      priceMaxCoins: env.PRICE_MAX_COINS,
      originalUrlTtlSeconds: env.ORIGINAL_URL_TTL_SECONDS,
      previewUrlTtlSeconds: env.PREVIEW_URL_TTL_SECONDS,
      previewStyle: env.PREVIEW_STYLE,
    },
  };
}
