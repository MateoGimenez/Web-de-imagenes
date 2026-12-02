import type { CookieOptions, Request, Response } from 'express';
import type { AppConfig } from '../../config/app-config.js';

/**
 * En producción usamos el prefijo `__Host-`: el navegador solo acepta la cookie si es Secure,
 * con Path=/ y sin Domain. Eso impide que un subdominio la pise.
 * En desarrollo (http://localhost) no se puede usar Secure, así que va sin prefijo.
 */
export function cookieNames(config: Pick<AppConfig, 'isProduction'>) {
  const prefix = config.isProduction ? '__Host-' : '';
  return { session: `${prefix}sid`, csrf: `${prefix}csrf` } as const;
}

export function baseCookieOptions(config: Pick<AppConfig, 'isProduction'>): CookieOptions {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    path: '/',
  };
}

/** Lee una cookie como string (cookie-parser tipa `req.cookies` como `any`). */
export function readCookie(req: Request, name: string): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function setSessionCookie(
  res: Response,
  config: Pick<AppConfig, 'isProduction'>,
  token: string,
  expiresAt: Date,
): void {
  res.cookie(cookieNames(config).session, token, {
    ...baseCookieOptions(config),
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: Response, config: Pick<AppConfig, 'isProduction'>): void {
  res.clearCookie(cookieNames(config).session, baseCookieOptions(config));
}
