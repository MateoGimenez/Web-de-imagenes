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
  /** URL temporal para descargar el objeto. */
  signedUrl(key: string, ttlSeconds: number): Promise<string>;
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
