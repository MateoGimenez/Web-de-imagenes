import type { SessionUser, UserRole } from '@app/shared';

/** Datos del usuario logueado que los middlewares cuelgan de `req.auth`. */
export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  emailVerifiedAt: Date | null;
  creatorProfile: { id: string; handle: string; isActive: boolean } | null;
}

export interface AuthContext {
  sessionId: string;
  user: AuthUser;
}

/** Lo que se le devuelve al frontend: sin hash de contraseña ni datos internos. */
export function toSessionUser(user: AuthUser): SessionUser {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerifiedAt !== null,
    creatorHandle: user.creatorProfile?.handle ?? null,
  };
}

/** `select` de Prisma que trae exactamente los campos de AuthUser. */
export const AUTH_USER_SELECT = {
  id: true,
  email: true,
  role: true,
  emailVerifiedAt: true,
  creatorProfile: { select: { id: true, handle: true, isActive: true } },
} as const;
