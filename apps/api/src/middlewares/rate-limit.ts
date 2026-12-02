import { emailSchema } from '@app/shared';
import type { Request, RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { RateLimitRule } from '../config/app-config.js';

/**
 * Rate limiting en memoria.
 * PENDIENTE (etapa 7): con más de una instancia de la API hace falta un store compartido
 * (Redis o Postgres); si no, cada instancia cuenta por separado.
 */

interface LimiterOptions {
  rule: RateLimitRule;
  key: (req: Request) => string;
  /** Si es true, solo cuentan los pedidos que terminan en error (p. ej. logins fallidos). */
  onlyFailures?: boolean;
}

function createLimiter({ rule, key, onlyFailures = false }: LimiterOptions): RequestHandler {
  return rateLimit({
    windowMs: rule.windowMs,
    limit: rule.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: onlyFailures,
    keyGenerator: key,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Demasiados intentos. Esperá unos minutos y probá de nuevo.',
        },
      });
    },
  });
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

export const limitByIp = (rule: RateLimitRule, onlyFailures = false) =>
  createLimiter({ rule, key: byIp, onlyFailures });

export const limitByEmail = (rule: RateLimitRule, onlyFailures = false) =>
  createLimiter({ rule, key: byEmail, onlyFailures });

export const limitByUser = (rule: RateLimitRule) => createLimiter({ rule, key: byUser });
