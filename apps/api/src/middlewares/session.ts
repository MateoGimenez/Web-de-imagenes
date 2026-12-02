import type { RequestHandler } from 'express';
import type { AppConfig } from '../config/app-config.js';
import {
  clearSessionCookie,
  cookieNames,
  readCookie,
  setSessionCookie,
} from '../modules/auth/session-cookie.js';
import type { SessionService } from '../modules/auth/session.service.js';

/** Lee la cookie de sesión y, si es válida, deja el usuario en `req.auth`. Nunca rechaza. */
export function loadSession(
  sessions: SessionService,
  config: Pick<AppConfig, 'isProduction'>,
): RequestHandler {
  const cookieName = cookieNames(config).session;

  return async (req, res, next) => {
    const token = readCookie(req, cookieName);
    if (!token) {
      next();
      return;
    }

    const session = await sessions.validate(token);
    if (!session) {
      clearSessionCookie(res, config);
      next();
      return;
    }

    req.auth = { sessionId: session.sessionId, user: session.user };
    if (session.renewedUntil) setSessionCookie(res, config, token, session.renewedUntil);
    next();
  };
}
