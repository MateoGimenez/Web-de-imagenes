// Valores que deben coincidir con los enums de Prisma (apps/api/prisma/schema.prisma).

export const USER_ROLES = ['USER', 'CREATOR', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const IMAGE_STATUSES = ['PROCESSING', 'PUBLISHED', 'HIDDEN', 'REMOVED'] as const;
export type ImageStatus = (typeof IMAGE_STATUSES)[number];

export const ORDER_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Lugares de la web donde el dueño pone sus fotos (panel > Tu web):
 * wall = copias de la galería 3D del inicio, coverage = foto de "Cobertura de eventos",
 * sport = fotos de "Deportes que cubro" (con su deporte en `label`), auth = foto de ingreso/registro.
 */
export const SITE_IMAGE_SLOTS = ['wall', 'coverage', 'sport', 'auth'] as const;
export type SiteImageSlot = (typeof SITE_IMAGE_SLOTS)[number];
/** Cuántas fotos entran en cada lugar. */
export const SITE_IMAGE_LIMITS: Record<SiteImageSlot, number> = {
  wall: 12,
  coverage: 1,
  sport: 8,
  auth: 1,
};

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const REPORT_STATUSES = ['OPEN', 'RESOLVED', 'DISMISSED'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** Motivos para denunciar una foto. */
export const REPORT_REASONS = ['privacy', 'copyright', 'inappropriate', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
