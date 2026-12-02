import {
  type CsrfResponse,
  forgotPasswordInputSchema,
  loginInputSchema,
  type MeResponse,
  type MessageResponse,
  registerInputSchema,
  resetPasswordInputSchema,
  verifyEmailInputSchema,
} from '@app/shared';
import { Router } from 'express';
import type { AppConfig } from '../../config/app-config.js';
import { getAuth, requireAuth } from '../../middlewares/auth-guards.js';
import { issueCsrfToken } from '../../middlewares/csrf.js';
import { limitByEmail, limitByIp, limitByUser } from '../../middlewares/rate-limit.js';
import { toSessionUser } from './auth-context.js';
import type { AuthService } from './auth.service.js';
import { clearSessionCookie, cookieNames, readCookie, setSessionCookie } from './session-cookie.js';
import type { SessionService } from './session.service.js';

export interface AuthRoutesDeps {
  auth: AuthService;
  sessions: SessionService;
  config: Pick<AppConfig, 'isProduction' | 'sessionSecret' | 'rateLimits'>;
}

const message = (text: string): MessageResponse => ({ message: text });

export function authRouter({ auth, sessions, config }: AuthRoutesDeps): Router {
  const router = Router();
  const limits = config.rateLimits;

  router.get('/csrf', (req, res) => {
    const body: CsrfResponse = { csrfToken: issueCsrfToken(req, res, config) };
    res.set('Cache-Control', 'no-store').json(body);
  });

  router.get('/me', (req, res) => {
    const body: MeResponse = { user: req.auth ? toSessionUser(req.auth.user) : null };
    res.set('Cache-Control', 'no-store').json(body);
  });

  router.post('/register', limitByIp(limits.registerPerIp), async (req, res) => {
    await auth.register(registerInputSchema.parse(req.body));
    res
      .status(201)
      .json(message('Listo. Si el email es válido, te enviamos un enlace para confirmarlo.'));
  });

  router.post(
    '/login',
    limitByIp(limits.loginPerIp),
    limitByEmail(limits.loginFailuresPerEmail, true),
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

  router.post('/verify-email', limitByIp(limits.emailTokenPerIp), async (req, res) => {
    const { token } = verifyEmailInputSchema.parse(req.body);
    await auth.verifyEmail(token);
    res.json(message('Tu email quedó confirmado.'));
  });

  router.post(
    '/resend-verification',
    requireAuth,
    limitByUser(limits.resendVerificationPerUser),
    async (req, res) => {
      const sent = await auth.resendVerification(getAuth(req).user);
      res.json(message(sent ? 'Te enviamos un nuevo enlace.' : 'Tu email ya estaba confirmado.'));
    },
  );

  router.post('/forgot-password', limitByIp(limits.passwordResetPerIp), async (req, res) => {
    await auth.requestPasswordReset(forgotPasswordInputSchema.parse(req.body));
    res.json(message('Si el email está registrado, te enviamos un enlace para restablecerla.'));
  });

  router.post('/reset-password', limitByIp(limits.emailTokenPerIp), async (req, res) => {
    await auth.resetPassword(resetPasswordInputSchema.parse(req.body));
    clearSessionCookie(res, config);
    res.json(message('Tu contraseña cambió. Ya podés iniciar sesión.'));
  });

  return router;
}
