import type { UserRole } from '@app/shared';
import type { Request, RequestHandler } from 'express';
import { forbidden, unauthorized } from '../lib/http-error.js';
import type { AuthContext } from '../modules/auth/auth-context.js';

/** Devuelve la sesión del pedido o lanza 401. Para usar dentro de rutas protegidas. */
export function getAuth(req: Request): AuthContext {
  if (!req.auth) throw unauthorized();
  return req.auth;
}

/** Exige una sesión válida. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  next(req.auth ? undefined : unauthorized());
};

/** Exige el email verificado (para comprar, desbloquear o ser creador). */
export const requireVerifiedEmail: RequestHandler = (req, _res, next) => {
  if (!req.auth) {
    next(unauthorized());
    return;
  }
  next(
    req.auth.user.emailVerifiedAt
      ? undefined
      : forbidden('EMAIL_NOT_VERIFIED', 'Primero confirmá tu email'),
  );
};

/** Exige alguno de los roles indicados. */
export function requireRole(...roles: readonly UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(unauthorized());
      return;
    }
    next(roles.includes(req.auth.user.role) ? undefined : forbidden());
  };
}

/** Exige un perfil de creador activo. */
export const requireCreator: RequestHandler = (req, _res, next) => {
  if (!req.auth) {
    next(unauthorized());
    return;
  }
  next(
    req.auth.user.creatorProfile?.isActive
      ? undefined
      : forbidden('NOT_A_CREATOR', 'Necesitás un perfil de creador activo'),
  );
};
