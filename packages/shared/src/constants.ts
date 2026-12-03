// Valores que deben coincidir con los enums de Prisma (apps/api/prisma/schema.prisma).

export const USER_ROLES = ['USER', 'CREATOR', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const IMAGE_STATUSES = ['PROCESSING', 'PUBLISHED', 'HIDDEN', 'REMOVED'] as const;
export type ImageStatus = (typeof IMAGE_STATUSES)[number];

export const COIN_TRANSACTION_TYPES = [
  'PURCHASE',
  'UNLOCK_SPEND',
  'UNLOCK_EARN',
  'FEE',
  'REFUND',
  'ADJUSTMENT',
  'PAYOUT',
  'PURCHASE_REVERSAL',
] as const;
export type CoinTransactionType = (typeof COIN_TRANSACTION_TYPES)[number];

export const COIN_PURCHASE_STATUSES = ['PENDING', 'PAID', 'FAILED', 'REFUNDED'] as const;
export type CoinPurchaseStatus = (typeof COIN_PURCHASE_STATUSES)[number];

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
