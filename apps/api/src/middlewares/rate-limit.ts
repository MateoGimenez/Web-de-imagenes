import { emailSchema } from '@app/shared';
import type { Request, RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit, type Store } from 'express-rate-limit';
import type { RateLimitConfig } from '../config/app-config.js';

/**
 * Rate limiting. Los contadores viven en un store compartido (Postgres en la app real),
 * así valen para todas las instancias de la API.
 */

/** Nombre de un límite (las claves de RateLimitConfig). Es también el prefijo del contador. */
export type RateLimitName = keyof RateLimitConfig;

/** Crea el store de un límite. Recibe el prefijo que separa sus contadores de los demás. */
export type RateLimitStoreFactory = (prefix: string) => Store;

function tooManyRequests(): RequestHandler {
  return (_req, res) => {
    res.status(429).json({
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Demasiados intentos. Esperá unos minutos y probá de nuevo.',
      },
    });
  };
}

const byIp = (req: Request) => `ip:${ipKeyGenerator(req.ip ?? 'unknown')}`;

/** Clave por email del body (normalizado). Si el body no trae un email válido, usa la IP. */
const byEmail = (req: Request) => {
  const body: unknown = req.body;
  const raw = typeof body === 'object' && body !== null && 'email' in body ? body.email : undefined;
  const parsed = emailSchema.safeParse(raw);
  return parsed.success ? `email:${parsed.data}` : byIp(req);
};

const byUser = (req: Request) => (req.auth ? `user:${req.auth.user.id}` : byIp(req));

export function createRateLimiters(rules: RateLimitConfig, createStore: RateLimitStoreFactory) {
  function limiter(
    name: RateLimitName,
    key: (req: Request) => string,
    onlyFailures = false,
  ): RequestHandler {
    const rule = rules[name];
    return rateLimit({
      windowMs: rule.windowMs,
      limit: rule.limit,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      skipSuccessfulRequests: onlyFailures,
      keyGenerator: key,
      store: createStore(`${name}:`),
      handler: tooManyRequests(),
    });
  }

  return {
    byIp: (name: RateLimitName, onlyFailures = false) => limiter(name, byIp, onlyFailures),
    /** Si es true, solo cuentan los pedidos que terminan en error (p. ej. logins fallidos). */
    byEmail: (name: RateLimitName, onlyFailures = false) => limiter(name, byEmail, onlyFailures),
    byUser: (name: RateLimitName, onlyFailures = false) => limiter(name, byUser, onlyFailures),
  };
}

export type RateLimiters = ReturnType<typeof createRateLimiters>;
