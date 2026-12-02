import type { Request, RequestHandler } from 'express';
import multer from 'multer';
import { badRequest, HttpError } from '../lib/http-error.js';

/**
 * Recibe UN archivo en memoria (campo `file`) con tamaño máximo.
 * El tipo real se valida después, leyendo los bytes (ver image-processing.ts).
 */
export function singleImageUpload(maxBytes: number): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 10, fieldSize: 10 * 1024, parts: 12 },
  }).single('file');

  return (req, res, next) => {
    upload(req, res, (error: unknown) => {
      if (error instanceof multer.MulterError) {
        next(
          error.code === 'LIMIT_FILE_SIZE'
            ? new HttpError(
                413,
                'FILE_TOO_LARGE',
                `El archivo supera el máximo de ${String(Math.floor(maxBytes / 1024 / 1024))} MB`,
              )
            : badRequest('INVALID_UPLOAD', 'La subida no es válida'),
        );
        return;
      }
      next(error);
    });
  };
}

/** Devuelve el archivo subido o lanza 400 si no vino. */
export function getUploadedFile(req: Request): Buffer {
  if (!req.file) throw badRequest('FILE_REQUIRED', 'Elegí una imagen para subir');
  return req.file.buffer;
}
