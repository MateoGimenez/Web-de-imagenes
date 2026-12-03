import type { Env } from '../../config/env.js';
import { createS3Storage } from './s3-storage.js';

/** Lo único que se hace con el bucket público: subir y borrar copias. Nunca se firma ni se lee. */
export interface PublicBucket {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  delete(keys: readonly string[]): Promise<void>;
}

/**
 * CDN opcional para las vistas previas PROTEGIDAS (con marca de agua o desenfoque).
 * Es un bucket público APARTE: el de los originales sigue siendo privado.
 */
export interface PreviewCdn {
  bucket: PublicBucket;
  /**
   * Dirección pública del bucket, sin "/" al final. null = el CDN se está apagando:
   * no se publica nada y el mantenimiento borra las copias que queden.
   */
  publicBaseUrl: string | null;
}

/** Arma el CDN desde el entorno, o undefined si no está configurado. */
export function createPreviewCdnFromEnv(env: Env): PreviewCdn | undefined {
  if (!env.CDN_PREVIEWS_BUCKET) return undefined;
  const bucket = createS3Storage({
    endpoint: env.S3_ENDPOINT ?? '',
    region: env.S3_REGION,
    bucket: env.CDN_PREVIEWS_BUCKET,
    accessKeyId: env.S3_ACCESS_KEY_ID ?? '',
    secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? '',
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    // `public`: el CDN puede guardar la copia. Corto, para que una foto ocultada o retirada
    // deje de verse pronto aunque alguien tenga el enlace (ver README: purgar el CDN).
    cacheControl: `public, max-age=${String(env.CDN_PREVIEWS_MAX_AGE_SECONDS)}`,
  });
  return { bucket, publicBaseUrl: env.CDN_PREVIEWS_PUBLIC_URL ?? null };
}
