import type { ImageAccess, ImageStatus } from '@app/shared';
import type { AuthUser } from '../auth/auth-context.js';

/** Datos mínimos de una imagen para decidir quién puede ver qué. */
export interface AccessCheckImage {
  creatorId: string;
  isPaid: boolean;
  status: ImageStatus;
}

export function isOwner(image: AccessCheckImage, viewer: AuthUser | undefined): boolean {
  return viewer?.creatorProfile?.id === image.creatorId;
}

/** Relación de quien mira con el original de la imagen. */
export function resolveAccess(
  image: AccessCheckImage,
  viewer: AuthUser | undefined,
  hasUnlocked: boolean,
): ImageAccess {
  if (isOwner(image, viewer)) return 'owner';
  if (hasUnlocked) return 'unlocked';
  if (!image.isPaid) return 'free';
  return 'locked';
}

/**
 * ¿Puede ver la ficha (vista previa) de la imagen?
 * - PUBLISHED: cualquiera.
 * - HIDDEN: solo el creador y quien ya la había desbloqueado (pagó, no pierde el acceso).
 * - PROCESSING / REMOVED: nadie desde la API pública.
 */
export function canSeeImage(image: AccessCheckImage, access: ImageAccess): boolean {
  if (image.status === 'PUBLISHED') return true;
  if (image.status === 'HIDDEN') return access === 'owner' || access === 'unlocked';
  return false;
}

/**
 * Regla de oro: el original solo se entrega si la imagen es gratis,
 * el usuario la desbloqueó o es su creador. Y además tiene que poder ver la ficha.
 */
export function canGetOriginal(image: AccessCheckImage, access: ImageAccess): boolean {
  return access !== 'locked' && canSeeImage(image, access);
}
