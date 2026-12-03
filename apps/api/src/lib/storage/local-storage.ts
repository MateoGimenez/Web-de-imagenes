import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { hmac, safeEqual } from '../crypto.js';
import { badRequest, forbidden, HttpError } from '../http-error.js';
import {
  CONTENT_TYPE_BY_EXTENSION,
  type ObjectStorage,
  STORAGE_KEY_PATTERN,
  signingWindow,
  type StoredExtension,
} from './object-storage.js';

/**
 * Driver de disco, SOLO para desarrollo sin Docker y para tests (en producción está prohibido
 * por la validación del entorno). Imita a R2: los archivos se sirven únicamente con una URL
 * firmada con HMAC que vence, a través de la ruta /api/local-storage/.
 */

export const LOCAL_STORAGE_ROUTE = '/api/local-storage';

interface LocalStorageOptions {
  directory: string;
  secret: string;
}

function signature(secret: string, key: string, expiresAt: number): string {
  return hmac(secret, `storage:${key}:${String(expiresAt)}`);
}

function resolvePath(directory: string, key: string): string {
  if (!STORAGE_KEY_PATTERN.test(key)) throw badRequest('INVALID_KEY', 'Clave inválida');
  return path.join(directory, key);
}

export function createLocalStorage({ directory, secret }: LocalStorageOptions): ObjectStorage {
  const root = path.resolve(directory);

  return {
    async put(key, body) {
      const filePath = resolvePath(root, key);
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, body);
    },

    get(key) {
      return readFile(resolvePath(root, key));
    },

    async delete(keys) {
      await Promise.all(keys.map((key) => rm(resolvePath(root, key), { force: true })));
    },

    signedUrl(key, ttlSeconds, options) {
      resolvePath(root, key);
      const { expiresAt } = signingWindow(ttlSeconds, options?.reusable ?? false);
      const query = new URLSearchParams({
        exp: String(expiresAt),
        sig: signature(secret, key, expiresAt),
      });
      return Promise.resolve(`${LOCAL_STORAGE_ROUTE}/${key}?${query.toString()}`);
    },
  };
}

/** Ruta que sirve los archivos del driver local verificando firma y vencimiento. */
export function localStorageRouter({ directory, secret }: LocalStorageOptions): Router {
  const root = path.resolve(directory);
  const router = Router();

  router.get('/*key', async (req, res) => {
    const key = req.params.key.join('/');
    const filePath = resolvePath(root, key);
    const expiresAt = Number(req.query.exp);
    const sig = typeof req.query.sig === 'string' ? req.query.sig : '';

    const now = Math.floor(Date.now() / 1000);
    if (!Number.isInteger(expiresAt) || expiresAt < now) {
      throw forbidden('URL_EXPIRED', 'El enlace venció');
    }
    if (!safeEqual(sig, signature(secret, key, expiresAt))) {
      throw forbidden('INVALID_SIGNATURE', 'Firma inválida');
    }

    const body = await readFile(filePath).catch(() => {
      throw new HttpError(404, 'NOT_FOUND', 'Recurso no encontrado');
    });
    const extension = path.extname(key).slice(1) as StoredExtension;
    res
      .type(CONTENT_TYPE_BY_EXTENSION[extension])
      .set('Cache-Control', `private, max-age=${String(expiresAt - now)}`)
      .send(body);
  });

  return router;
}
