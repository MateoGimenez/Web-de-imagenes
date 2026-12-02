import type { Request, RequestHandler, Response } from 'express';
import type { AppConfig } from '../config/app-config.js';
import { generateToken, hmac, safeEqual } from '../lib/crypto.js';
import { forbidden } from '../lib/http-error.js';
import { baseCookieOptions, cookieNames, readCookie } from '../modules/auth/session-cookie.js';

/**
 * Protección CSRF con "double submit" firmado:
 * - La cookie httpOnly `csrf` guarda un valor aleatorio.
 * - GET /api/auth/csrf devuelve HMAC(SESSION_SECRET, valor) para que el frontend lo mande
 *   en la cabecera `X-CSRF-Token` de cada POST/PUT/PATCH/DELETE.
 * Un sitio ajeno no puede leer la cookie ni la respuesta (CORS cerrado), y aunque lograra
 * plantar una cookie propia no podría calcular el HMAC sin el secreto.
 */

export const CSRF_HEADER = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Rutas llamadas por servidores externos (webhooks de pago), que se autentican con firma propia. */
const EXEMPT_PREFIXES = ['/api/webhooks/'];

type CsrfConfig = Pick<AppConfig, 'isProduction' | 'sessionSecret'>;

function tokenFor(config: CsrfConfig, secretValue: string): string {
  return hmac(config.sessionSecret, `csrf:${secretValue}`);
}

function readSecret(req: Request, config: CsrfConfig): string | undefined {
  return readCookie(req, cookieNames(config).csrf);
}

/** Devuelve el token CSRF del navegador, creando la cookie si todavía no existe. */
export function issueCsrfToken(req: Request, res: Response, config: CsrfConfig): string {
  let secretValue = readSecret(req, config);
  if (!secretValue) {
    secretValue = generateToken();
    res.cookie(cookieNames(config).csrf, secretValue, baseCookieOptions(config));
  }
  return tokenFor(config, secretValue);
}

export function csrfProtection(config: CsrfConfig): RequestHandler {
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method) || EXEMPT_PREFIXES.some((p) => req.path.startsWith(p))) {
      next();
      return;
    }

    const secretValue = readSecret(req, config);
    const headerToken = req.get(CSRF_HEADER);
    if (!secretValue || !headerToken || !safeEqual(headerToken, tokenFor(config, secretValue))) {
      next(forbidden('CSRF_INVALID', 'Token de seguridad inválido. Recargá la página.'));
      return;
    }
    next();
  };
}
