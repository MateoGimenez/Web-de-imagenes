import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Token aleatorio de 32 bytes en base64url (43 caracteres, seguro para URLs y cookies). */
export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Hash SHA-256 para guardar tokens en la base sin poder reconstruirlos. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function hmac(secret: string, value: string): string {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

/** Compara dos strings en tiempo constante (evita ataques de temporización). */
export function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  return bufferA.length === bufferB.length && timingSafeEqual(bufferA, bufferB);
}
