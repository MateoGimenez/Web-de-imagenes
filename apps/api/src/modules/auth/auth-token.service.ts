import type { AuthTokenType, PrismaClient } from '../../generated/prisma/client.js';
import { generateToken, hashToken } from '../../lib/crypto.js';

/** Tokens de un solo uso que se mandan por email. En la base solo se guarda el hash. */
export function createAuthTokenService(prisma: PrismaClient) {
  return {
    /** Emite un token nuevo e invalida los anteriores sin usar del mismo tipo. */
    async issue(userId: string, type: AuthTokenType, ttlMs: number): Promise<string> {
      const token = generateToken();
      await prisma.$transaction([
        prisma.authToken.deleteMany({ where: { userId, type, usedAt: null } }),
        prisma.authToken.create({
          data: {
            userId,
            type,
            tokenHash: hashToken(token),
            expiresAt: new Date(Date.now() + ttlMs),
          },
        }),
      ]);
      return token;
    },

    /**
     * Consume el token: si es válido lo marca como usado y devuelve el id del usuario.
     * El `updateMany` con `usedAt: null` garantiza que dos pedidos simultáneos no lo usen dos veces.
     */
    async consume(token: string, type: AuthTokenType): Promise<string | null> {
      const now = new Date();
      const record = await prisma.authToken.findUnique({ where: { tokenHash: hashToken(token) } });
      if (record?.type !== type || record.usedAt || record.expiresAt <= now) return null;

      const { count } = await prisma.authToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: now },
      });
      return count === 1 ? record.userId : null;
    },
  };
}

export type AuthTokenService = ReturnType<typeof createAuthTokenService>;
