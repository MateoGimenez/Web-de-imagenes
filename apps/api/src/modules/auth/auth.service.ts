import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from '@app/shared';
import type { AppConfig } from '../../config/app-config.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { badRequest, HttpError } from '../../lib/http-error.js';
import type { Logger } from '../../lib/logger.js';
import type { MailMessage, Mailer } from '../../lib/mailer.js';
import { isUniqueViolation } from '../../lib/prisma.js';
import { AUTH_USER_SELECT, type AuthUser } from './auth-context.js';
import {
  alreadyRegisteredEmail,
  passwordChangedEmail,
  passwordResetEmail,
  verificationEmail,
} from './auth.emails.js';
import type { AuthTokenService } from './auth-token.service.js';
import { hashPassword, verifyPassword } from './password.js';
import type { CreatedSession, SessionService } from './session.service.js';

export interface AuthServiceDeps {
  prisma: PrismaClient;
  mailer: Mailer;
  logger: Logger;
  config: Pick<AppConfig, 'appUrl' | 'emailVerificationTtlMs' | 'passwordResetTtlMs'>;
  sessions: SessionService;
  tokens: AuthTokenService;
}

const INVALID_TOKEN = () =>
  badRequest('INVALID_TOKEN', 'El enlace no es válido o ya venció. Pedí uno nuevo.');

export function createAuthService(deps: AuthServiceDeps) {
  const { prisma, logger, config, sessions, tokens } = deps;

  /** Un email que falla no debe romper el pedido ni revelar nada: se loguea y se sigue. */
  async function sendMail(message: MailMessage): Promise<void> {
    try {
      await deps.mailer.send(message);
    } catch (error) {
      logger.error({ err: error, subject: message.subject }, 'No se pudo enviar el email');
    }
  }

  async function sendVerification(userId: string, email: string): Promise<void> {
    const token = await tokens.issue(userId, 'EMAIL_VERIFICATION', config.emailVerificationTtlMs);
    await sendMail(verificationEmail(email, config.appUrl, token));
  }

  return {
    /**
     * Registro. Responde igual exista o no el email (no revela qué emails están registrados).
     * Si ya existe, se le avisa al dueño por email en lugar de crear otra cuenta.
     */
    async register({ email, password }: RegisterInput): Promise<void> {
      // Se calcula el hash siempre para que el tiempo de respuesta no delate si el email existe.
      const passwordHash = await hashPassword(password);
      try {
        const user = await prisma.user.create({
          data: { email, passwordHash, wallet: { create: {} } },
          select: { id: true },
        });
        await sendVerification(user.id, email);
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        await sendMail(alreadyRegisteredEmail(email, config.appUrl));
      }
    },

    /** Login. Mismo error para email inexistente y contraseña incorrecta. */
    async login(
      { email, password }: LoginInput,
      userAgent: string | undefined,
    ): Promise<{ user: AuthUser; session: CreatedSession }> {
      const record = await prisma.user.findUnique({
        where: { email },
        select: { ...AUTH_USER_SELECT, passwordHash: true },
      });
      const valid = await verifyPassword(record?.passwordHash, password);
      if (!record || !valid) {
        throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email o contraseña incorrectos');
      }

      const { passwordHash: _passwordHash, ...user } = record;
      const session = await sessions.create(user.id, userAgent);
      return { user, session };
    },

    async verifyEmail(token: string): Promise<void> {
      const userId = await tokens.consume(token, 'EMAIL_VERIFICATION');
      if (!userId) throw INVALID_TOKEN();
      await prisma.user.updateMany({
        where: { id: userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
    },

    /** Reenvía el email de verificación. Devuelve false si ya estaba verificado. */
    async resendVerification(user: AuthUser): Promise<boolean> {
      if (user.emailVerifiedAt) return false;
      await sendVerification(user.id, user.email);
      return true;
    },

    /** "Olvidé mi contraseña". Responde igual exista o no el email. */
    async requestPasswordReset({ email }: ForgotPasswordInput): Promise<void> {
      const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      if (!user) return;
      const token = await tokens.issue(user.id, 'PASSWORD_RESET', config.passwordResetTtlMs);
      await sendMail(passwordResetEmail(email, config.appUrl, token));
    },

    /**
     * Cambia la contraseña con un token de recuperación y cierra TODAS las sesiones.
     * Quien usó el enlace demostró ser dueño del email, así que también queda verificado.
     */
    async resetPassword({ token, password }: ResetPasswordInput): Promise<void> {
      const userId = await tokens.consume(token, 'PASSWORD_RESET');
      if (!userId) throw INVALID_TOKEN();

      const passwordHash = await hashPassword(password);
      const user = await prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
        select: { email: true, emailVerifiedAt: true },
      });
      if (!user.emailVerifiedAt) {
        await prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
      }
      await sessions.revokeAllForUser(userId);
      await sendMail(passwordChangedEmail(user.email));
    },

    /**
     * Cambio de contraseña con la sesión iniciada. Pide la actual (una sesión robada sola no
     * alcanza para cambiarla) y cierra las sesiones de los OTROS dispositivos: quien la cambió
     * sigue adentro. Devuelve cuántas sesiones se cerraron.
     */
    async changePassword(
      user: AuthUser,
      currentSessionId: string,
      { currentPassword, newPassword }: ChangePasswordInput,
    ): Promise<number> {
      const record = await prisma.user.findUnique({
        where: { id: user.id },
        select: { passwordHash: true },
      });
      if (!(await verifyPassword(record?.passwordHash, currentPassword))) {
        throw badRequest('WRONG_PASSWORD', 'La contraseña actual no es correcta');
      }

      const passwordHash = await hashPassword(newPassword);
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
      const revoked = await sessions.revokeOthers(user.id, currentSessionId);
      await sendMail(passwordChangedEmail(user.email, true));
      return revoked;
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
