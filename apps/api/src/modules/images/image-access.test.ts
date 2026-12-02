import type { ImageStatus } from '@app/shared';
import { describe, expect, it } from 'vitest';
import type { AuthUser } from '../auth/auth-context.js';
import { canGetOriginal, canSeeImage, resolveAccess } from './image-access.js';

const CREATOR_ID = 'creator-1';

const owner: AuthUser = {
  id: 'u1',
  email: 'owner@test.com',
  role: 'CREATOR',
  emailVerifiedAt: new Date(),
  creatorProfile: { id: CREATOR_ID, handle: 'ana', isActive: true },
};
const stranger: AuthUser = { ...owner, id: 'u2', role: 'USER', creatorProfile: null };

const image = (isPaid: boolean, status: ImageStatus = 'PUBLISHED') => ({
  creatorId: CREATOR_ID,
  isPaid,
  status,
});

describe('resolveAccess', () => {
  it('distingue creador, desbloqueada, gratis y bloqueada', () => {
    expect(resolveAccess(image(true), owner, false)).toBe('owner');
    expect(resolveAccess(image(true), stranger, true)).toBe('unlocked');
    expect(resolveAccess(image(false), undefined, false)).toBe('free');
    expect(resolveAccess(image(true), undefined, false)).toBe('locked');
    expect(resolveAccess(image(true), stranger, false)).toBe('locked');
  });
});

describe('canGetOriginal', () => {
  it('nunca entrega el original de una imagen de pago bloqueada', () => {
    expect(canGetOriginal(image(true), 'locked')).toBe(false);
  });

  it('entrega originales gratis publicados, propios y desbloqueados', () => {
    expect(canGetOriginal(image(false), 'free')).toBe(true);
    expect(canGetOriginal(image(true), 'owner')).toBe(true);
    expect(canGetOriginal(image(true), 'unlocked')).toBe(true);
  });

  it('una imagen oculta sigue disponible para su creador y para quien pagó, no para el resto', () => {
    expect(canGetOriginal(image(false, 'HIDDEN'), 'free')).toBe(false);
    expect(canGetOriginal(image(true, 'HIDDEN'), 'owner')).toBe(true);
    expect(canGetOriginal(image(true, 'HIDDEN'), 'unlocked')).toBe(true);
  });

  it('una imagen retirada por moderación no se entrega a nadie', () => {
    for (const access of ['free', 'owner', 'unlocked', 'locked'] as const) {
      expect(canGetOriginal(image(false, 'REMOVED'), access)).toBe(false);
      expect(canSeeImage(image(false, 'REMOVED'), access)).toBe(false);
    }
  });
});
