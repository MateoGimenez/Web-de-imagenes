import type { Env } from '../../config/env.js';
import { createLocalStorage } from './local-storage.js';
import type { ObjectStorage } from './object-storage.js';
import { createS3Storage } from './s3-storage.js';

export type { ObjectStorage } from './object-storage.js';

/** Elige el driver según el entorno (la validación de env garantiza los datos de S3). */
export function createStorageFromEnv(env: Env): ObjectStorage {
  if (env.STORAGE_DRIVER === 'local') {
    return createLocalStorage({ directory: env.STORAGE_LOCAL_DIR, secret: env.SESSION_SECRET });
  }
  return createS3Storage({
    endpoint: env.S3_ENDPOINT ?? '',
    region: env.S3_REGION,
    bucket: env.S3_BUCKET ?? '',
    accessKeyId: env.S3_ACCESS_KEY_ID ?? '',
    secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? '',
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
  });
}
