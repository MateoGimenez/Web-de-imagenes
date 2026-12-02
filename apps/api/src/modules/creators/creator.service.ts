import type { ActivateCreatorInput } from '@app/shared';
import type { PrismaClient } from '../../generated/prisma/client.js';
import { conflict } from '../../lib/http-error.js';
import { isUniqueViolation } from '../../lib/prisma.js';
import { AUTH_USER_SELECT, type AuthUser } from '../auth/auth-context.js';

/** Handles que no se pueden usar porque chocan con rutas o confunden a los usuarios. */
const RESERVED_HANDLES = new Set([
  'admin',
  'administrador',
  'api',
  'app',
  'ayuda',
  'cuenta',
  'login',
  'mis-compras',
  'registro',
  'soporte',
  'staff',
  'www',
]);

export function createCreatorService(prisma: PrismaClient) {
  return {
    /**
     * Activa el perfil de creador. El rol pasa a CREATOR (un ADMIN conserva su rol
     * y además tiene perfil). Se hace en una transacción para no dejar estados a medias.
     */
    async activate(user: AuthUser, input: ActivateCreatorInput): Promise<AuthUser> {
      if (user.creatorProfile) {
        throw conflict('ALREADY_CREATOR', 'Ya tenés un perfil de creador');
      }
      if (RESERVED_HANDLES.has(input.handle)) {
        throw conflict('HANDLE_TAKEN', 'Ese nombre de usuario no está disponible');
      }

      try {
        return await prisma.$transaction(async (tx) => {
          await tx.creatorProfile.create({
            data: { userId: user.id, handle: input.handle, displayName: input.displayName },
          });
          return tx.user.update({
            where: { id: user.id },
            data: user.role === 'USER' ? { role: 'CREATOR' } : {},
            select: AUTH_USER_SELECT,
          });
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        // Puede chocar el handle o el user_id (dos pedidos simultáneos del mismo usuario).
        throw conflict('HANDLE_TAKEN', 'Ese nombre de usuario no está disponible');
      }
    },
  };
}

export type CreatorService = ReturnType<typeof createCreatorService>;
