import {
  changePasswordInputSchema,
  type CsrfResponse,
  forgotPasswordInputSchema,
  loginInputSchema,
  type MeResponse,
  type MessageResponse,
  registerInputSchema,
  resetPasswordInputSchema,
  type RevokeSessionsResponse,
  type SessionListResponse,
  verifyEmailInputSchema,
} from '@app/shared';
import { z } from 'zod';
import { Router } from 'express';
import type { AppConfig } from '../../config/app-config.js';
import { HttpError } from '../../lib/http-error.js';
import { getAuth, requireAuth } from '../../middlewares/auth-guards.js';
import { issueCsrfToken } from '../../middlewares/csrf.js';
import type { RateLimiters } from '../../middlewares/rate-limit.js';
import { toSessionUser } from './auth-context.js';
import type { AuthService } from './auth.service.js';
import { clearSessionCookie, cookieNames, readCookie, setSessionCookie } from './session-cookie.js';
import type { SessionService } from './session.service.js';

export interface AuthRoutesDeps {
  auth: AuthService;
  sessions: SessionService;
  config: Pick<AppConfig, 'isProduction' | 'sessionSecret'>;
  limits: RateLimiters;
}

const message = (text: string): MessageResponse => ({ message: text });

export function authRouter({ auth, sessions, config, limits }: AuthRoutesDeps): Router {
  const router = Router();

  router.get('/csrf', (req, res) => {
    const body: CsrfResponse = { csrfToken: issueCsrfToken(req, res, config) };
    res.set('Cache-Control', 'no-store').json(body);
  });

  router.get('/me', (req, res) => {
    const body: MeResponse = { user: req.auth ? toSessionUser(req.auth.user) : null };
    res.set('Cache-Control', 'no-store').json(body);
  });

  router.post('/register', limits.byIp('registerPerIp'), async (req, res) => {
    await auth.register(registerInputSchema.parse(req.body));
    res
      .status(201)
      .json(message('Listo. Si el email es válido, te enviamos un enlace para confirmarlo.'));
  });

  router.post(
    '/login',
    limits.byIp('loginPerIp'),
    limits.byEmail('loginFailuresPerEmail', true),
    async (req, res) => {
      const input = loginInputSchema.parse(req.body);
      const { user, session } = await auth.login(input, req.get('user-agent'));

      // Rotación: si ya había una sesión en este navegador, se descarta.
      const previousToken = readCookie(req, cookieNames(config).session);
      if (previousToken) await sessions.revokeByToken(previousToken);
      setSessionCookie(res, config, session.token, session.expiresAt);
      const body: MeResponse = { user: toSessionUser(user) };
      res.json(body);
    },
  );

  router.post('/logout', async (req, res) => {
    if (req.auth) await sessions.revoke(req.auth.sessionId);
    clearSessionCookie(res, config);
    res.status(204).end();
  });

  router.post('/verify-email', limits.byIp('emailTokenPerIp'), async (req, res) => {
    const { token } = verifyEmailInputSchema.parse(req.body);
    await auth.verifyEmail(token);
    res.json(message('Tu email quedó confirmado.'));
  });

  router.post(
    '/resend-verification',
    requireAuth,
    limits.byUser('resendVerificationPerUser'),
    async (req, res) => {
      const sent = await auth.resendVerification(getAuth(req).user);
      res.json(message(sent ? 'Te enviamos un nuevo enlace.' : 'Tu email ya estaba confirmado.'));
    },
  );

  router.post('/forgot-password', limits.byIp('passwordResetPerIp'), async (req, res) => {
    await auth.requestPasswordReset(forgotPasswordInputSchema.parse(req.body));
    res.json(message('Si el email está registrado, te enviamos un enlace para restablecerla.'));
  });

  router.post('/reset-password', limits.byIp('emailTokenPerIp'), async (req, res) => {
    await auth.resetPassword(resetPasswordInputSchema.parse(req.body));
    clearSessionCookie(res, config);
    res.json(message('Tu contraseña cambió. Ya podés iniciar sesión.'));
  });

  // ---------- Con la sesión iniciada ("Mi cuenta") ----------

  router.post(
    '/change-password',
    requireAuth,
    limits.byUser('changePasswordFailuresPerUser', true),
    async (req, res) => {
      const { user, sessionId } = getAuth(req);
      const revoked = await auth.changePassword(
        user,
        sessionId,
        changePasswordInputSchema.parse(req.body),
      );
      res.json(
        message(
          revoked > 0
            ? 'Tu contraseña cambió y cerramos tus sesiones en los otros dispositivos.'
            : 'Tu contraseña cambió.',
        ),
      );
    },
  );

  router.get('/sessions', requireAuth, async (req, res) => {
    const { user, sessionId } = getAuth(req);
    const body: SessionListResponse = { items: await sessions.listForUser(user.id, sessionId) };
    res.set('Cache-Control', 'no-store').json(body);
  });

  router.post('/sessions/revoke-others', requireAuth, async (req, res) => {
    const { user, sessionId } = getAuth(req);
    const body: RevokeSessionsResponse = {
      revoked: await sessions.revokeOthers(user.id, sessionId),
    };
    res.json(body);
  });

  router.delete('/sessions/:id', requireAuth, async (req, res) => {
    const { user, sessionId } = getAuth(req);
    const id = z.uuid().safeParse(req.params.id);
    // Una sesión ajena o inexistente da 404 igual: no se revela si existe.
    if (!id.success) throw new HttpError(404, 'NOT_FOUND', 'Sesión no encontrada');
    if (id.data === sessionId) {
      throw new HttpError(400, 'CURRENT_SESSION', 'Para cerrar esta sesión, usá "Salir"');
    }
    if (!(await sessions.revokeOwn(user.id, id.data))) {
      throw new HttpError(404, 'NOT_FOUND', 'Sesión no encontrada');
    }
    res.status(204).end();
  });

  return router;
}
