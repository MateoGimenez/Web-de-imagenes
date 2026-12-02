import type { PrismaClient } from '../../generated/prisma/client.js';
import { generateToken, hashToken } from '../../lib/crypto.js';
import { AUTH_USER_SELECT, type AuthUser } from './auth-context.js';

export interface SessionServiceDeps {
  prisma: PrismaClient;
  sessionTtlMs: number;
}

export interface CreatedSession {
  token: string;
  expiresAt: Date;
}

export interface ValidSession {
  sessionId: string;
  user: AuthUser;
  /** Si la sesión se renovó, la nueva fecha de vencimiento (hay que actualizar la cookie). */
  renewedUntil: Date | null;
}

export function createSessionService({ prisma, sessionTtlMs }: SessionServiceDeps) {
  return {
    /** Crea una sesión nueva. El token va a la cookie; en la base queda solo su hash. */
    async create(userId: string, userAgent: string | undefined): Promise<CreatedSession> {
      const token = generateToken();
      const expiresAt = new Date(Date.now() + sessionTtlMs);
      await prisma.session.create({
        data: {
          userId,
          tokenHash: hashToken(token),
          expiresAt,
          userAgent: userAgent?.slice(0, 255) ?? null,
        },
      });
      // Limpieza oportunista de sesiones vencidas del mismo usuario.
      await prisma.session.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });
      return { token, expiresAt };
    },

    /**
     * Busca la sesión del token. Devuelve null si no existe o venció.
     * Renovación deslizante: si le queda menos de la mitad de vida, se extiende.
     */
    async validate(token: string): Promise<ValidSession | null> {
      const session = await prisma.session.findUnique({
        where: { tokenHash: hashToken(token) },
        select: { id: true, expiresAt: true, user: { select: AUTH_USER_SELECT } },
      });
      if (!session) return null;

      const now = Date.now();
      if (session.expiresAt.getTime() <= now) {
        await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
        return null;
      }

      let renewedUntil: Date | null = null;
      if (session.expiresAt.getTime() - now < sessionTtlMs / 2) {
        renewedUntil = new Date(now + sessionTtlMs);
        await prisma.session.update({
          where: { id: session.id },
          data: { expiresAt: renewedUntil, lastSeenAt: new Date(now) },
        });
      }

      return { sessionId: session.id, user: session.user, renewedUntil };
    },

    async revoke(sessionId: string): Promise<void> {
      await prisma.session.deleteMany({ where: { id: sessionId } });
    },

    async revokeByToken(token: string): Promise<void> {
      await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
    },

    /** Cierra todas las sesiones del usuario (por ejemplo, al cambiar la contraseña). */
    async revokeAllForUser(userId: string): Promise<void> {
      await prisma.session.deleteMany({ where: { userId } });
    },
  };
}

export type SessionService = ReturnType<typeof createSessionService>;
