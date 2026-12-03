/**
 * Almacenamiento de archivos. El bucket es PRIVADO: nada se lee sin una URL firmada
 * que vence en pocos minutos. Interfaz chica para poder cambiar de proveedor.
 */
export interface ObjectStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Lee un objeto (uso interno del servidor, p. ej. regenerar vistas previas). */
  get(key: string): Promise<Buffer>;
  /** Borra varios objetos. No falla si alguno ya no existe. */
  delete(keys: readonly string[]): Promise<void>;
  /**
   * URL temporal para descargar el objeto.
   * Con `reusable`, todos los pedidos de una misma ventana reciben la MISMA URL (vale entre
   * `ttlSeconds` y el doble): así el navegador la cachea. Solo para vistas previas, avatares y
   * portadas; los originales se firman siempre de cero y vencen en `ttlSeconds`.
   */
  signedUrl(key: string, ttlSeconds: number, options?: { reusable?: boolean }): Promise<string>;
}

/** Momento de firma y vencimiento (en segundos) de una URL. */
export interface SigningWindow {
  signedAt: number;
  expiresAt: number;
}

export function signingWindow(
  ttlSeconds: number,
  reusable: boolean,
  nowMs = Date.now(),
): SigningWindow {
  const now = Math.floor(nowMs / 1000);
  if (!reusable) return { signedAt: now, expiresAt: now + ttlSeconds };
  // Ventanas alineadas de `ttlSeconds`: dentro de una ventana la firma es idéntica y
  // vence al final de la ventana siguiente, así siempre le quedan al menos `ttlSeconds`.
  const signedAt = now - (now % ttlSeconds);
  return { signedAt, expiresAt: signedAt + 2 * ttlSeconds };
}

/** Tipos de contenido que se guardan, según la extensión de la clave. */
export const CONTENT_TYPE_BY_EXTENSION = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
} as const;

export type StoredExtension = keyof typeof CONTENT_TYPE_BY_EXTENSION;

/** Formato válido de clave: carpeta/…/archivo.ext, sin "..", sin caracteres raros. */
export const STORAGE_KEY_PATTERN = /^[a-z]+(?:\/[a-z0-9-]+)+\.(?:jpg|png|webp)$/;
