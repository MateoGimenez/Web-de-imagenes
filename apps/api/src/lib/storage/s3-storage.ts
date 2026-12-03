import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { type ObjectStorage, signingWindow } from './object-storage.js';

export interface S3StorageOptions {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  /** Cabecera Cache-Control de los objetos. Por defecto privada (ningún cache compartido). */
  cacheControl?: string;
}

/**
 * Cada clave es única y nunca se sobrescribe: el navegador puede guardarla.
 * `private`: ningún cache compartido (CDN, proxy) se queda con una copia.
 */
const PRIVATE_CACHE = 'private, max-age=31536000, immutable';

/**
 * Driver para Cloudflare R2 (y cualquier servicio compatible con S3, como MinIO).
 * Para R2: endpoint = https://<ACCOUNT_ID>.r2.cloudflarestorage.com y region = auto.
 */
export function createS3Storage(options: S3StorageOptions): ObjectStorage {
  const client = new S3Client({
    endpoint: options.endpoint,
    region: options.region,
    forcePathStyle: options.forcePathStyle,
    credentials: {
      accessKeyId: options.accessKeyId,
      secretAccessKey: options.secretAccessKey,
    },
  });
  const Bucket = options.bucket;

  return {
    async put(key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: options.cacheControl ?? PRIVATE_CACHE,
        }),
      );
    },

    async get(key) {
      const response = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      if (!response.Body) throw new Error(`Objeto vacío: ${key}`);
      return Buffer.from(await response.Body.transformToByteArray());
    },

    async delete(keys) {
      if (keys.length === 0) return;
      await client.send(
        new DeleteObjectsCommand({
          Bucket,
          Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
        }),
      );
    },

    signedUrl(key, ttlSeconds, options) {
      const { signedAt, expiresAt } = signingWindow(ttlSeconds, options?.reusable ?? false);
      return getSignedUrl(client, new GetObjectCommand({ Bucket, Key: key }), {
        signingDate: new Date(signedAt * 1000),
        expiresIn: expiresAt - signedAt,
      });
    },
  };
}
