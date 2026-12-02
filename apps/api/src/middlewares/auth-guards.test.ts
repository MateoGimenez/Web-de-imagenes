import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { HttpError } from '../lib/http-error.js';
import type { AuthUser } from '../modules/auth/auth-context.js';
import { requireCreator, requireRole, requireVerifiedEmail } from './auth-guards.js';

function userWith(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: '00000000-0000-7000-8000-000000000001',
    email: 'ana@test.com',
    role: 'USER',
    emailVerifiedAt: new Date(),
    creatorProfile: null,
    ...overrides,
  };
}

/** Ejecuta un middleware y devuelve el error que pasó a next() (o undefined). */
function run(
  middleware: (req: Request, res: Response, next: NextFunction) => void,
  user?: AuthUser,
): HttpError | undefined {
  const req = { auth: user ? { sessionId: 's', user } : undefined } as Request;
  const next = vi.fn();
  middleware(req, {} as Response, next);
  return next.mock.calls[0]?.[0] as HttpError | undefined;
}

describe('requireRole', () => {
  it('deja pasar solo a los roles indicados', () => {
    const onlyAdmin = requireRole('ADMIN');

    expect(run(onlyAdmin, userWith({ role: 'ADMIN' }))).toBeUndefined();
    expect(run(onlyAdmin, userWith({ role: 'CREATOR' }))?.status).toBe(403);
    expect(run(onlyAdmin)?.status).toBe(401);
  });
});

describe('requireVerifiedEmail', () => {
  it('rechaza emails sin confirmar', () => {
    expect(run(requireVerifiedEmail, userWith())).toBeUndefined();
    expect(run(requireVerifiedEmail, userWith({ emailVerifiedAt: null }))?.code).toBe(
      'EMAIL_NOT_VERIFIED',
    );
  });
});

describe('requireCreator', () => {
  it('exige un perfil de creador activo', () => {
    const active = { id: 'p', handle: 'ana', isActive: true };

    expect(run(requireCreator, userWith({ creatorProfile: active }))).toBeUndefined();
    expect(
      run(requireCreator, userWith({ creatorProfile: { ...active, isActive: false } }))?.code,
    ).toBe('NOT_A_CREATOR');
    expect(run(requireCreator, userWith())?.code).toBe('NOT_A_CREATOR');
  });
});
