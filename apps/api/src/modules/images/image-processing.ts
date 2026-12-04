import { ALLOWED_IMAGE_MIME_TYPES, type AllowedImageMimeType } from '@app/shared';
import { fileTypeFromBuffer } from 'file-type';
import sharp, { type OutputInfo, type Sharp } from 'sharp';
import { HttpError } from '../../lib/http-error.js';
import type { StoredExtension } from '../../lib/storage/object-storage.js';
import { WATERMARK_TILE_PNG_BASE64 } from './watermark-tile.generated.js';

const WATERMARK_TILE = Buffer.from(WATERMARK_TILE_PNG_BASE64, 'base64');

const EXTENSION_BY_MIME: Record<AllowedImageMimeType, StoredExtension> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** Tamaños máximos (lado más largo) de las versiones públicas. */
const SIZES = {
  thumb: 480,
  previewFree: 1600,
  /** La vista previa de pago es más chica: sirve para mirar, no para usar. */
  previewPaid: 960,
} as const;

export interface ProcessingOptions {
  isPaid: boolean;
  maxPixels: number;
  previewStyle: 'watermark' | 'blur';
}

export interface ProcessedImage {
  mimeType: AllowedImageMimeType;
  extension: StoredExtension;
  width: number;
  height: number;
  /** Original sin EXIF/GPS, con la orientación ya aplicada. */
  original: Buffer;
  /** WebP para el detalle; con marca de agua o desenfoque si es de pago. */
  preview: Buffer;
  /** WebP chico para la grilla; con marca de agua o desenfoque si es de pago. */
  thumb: Buffer;
  /** Solo en las de pago: la misma miniatura SIN protección (para quien la desbloqueó). */
  cleanThumb: Buffer | null;
}

/** Las versiones que se generan desde el original (al subir o al regenerar). */
export type PublicVersions = Pick<ProcessedImage, 'preview' | 'thumb' | 'cleanThumb'>;

/** Archivo que no es una imagen válida: se responde 400 sin detalles internos. */
export class InvalidImageError extends HttpError {
  constructor(message: string, options?: ErrorOptions) {
    super(400, 'INVALID_IMAGE', message, options);
  }
}

/**
 * Detecta el tipo REAL del archivo leyendo sus primeros bytes ("magic bytes").
 * No se confía en la extensión ni en el Content-Type que manda el navegador.
 */
export async function detectImageType(buffer: Buffer): Promise<AllowedImageMimeType | null> {
  const detected = await fileTypeFromBuffer(buffer);
  const mime = detected?.mime;
  return ALLOWED_IMAGE_MIME_TYPES.find((allowed) => allowed === mime) ?? null;
}

function load(buffer: Buffer, maxPixels: number): Sharp {
  // failOn 'error' rechaza archivos corruptos; limitInputPixels frena bombas de descompresión.
  return sharp(buffer, { limitInputPixels: maxPixels, failOn: 'error' }).rotate();
}

/**
 * Re-codifica el original. Sharp NO copia metadatos salvo que se le pida: así se borran
 * EXIF, GPS, XMP e IPTC. Solo se conserva el perfil de color para no alterar los colores.
 */
function encodeOriginal(
  image: Sharp,
  mimeType: AllowedImageMimeType,
): Promise<{ data: Buffer; info: OutputInfo }> {
  const withColorProfile = image.keepIccProfile();
  const encoded =
    mimeType === 'image/jpeg'
      ? withColorProfile.jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
      : mimeType === 'image/png'
        ? withColorProfile.png({ compressionLevel: 9 })
        : withColorProfile.webp({ quality: 95 });
  return encoded.toBuffer({ resolveWithObject: true });
}

/** Versión pública (WebP) de un tamaño dado, protegida si la imagen es de pago. */
async function encodePublicVersion(
  buffer: Buffer,
  maxSide: number,
  options: ProcessingOptions,
): Promise<Buffer> {
  // Se redimensiona primero (en un paso aparte) para que la marca de agua tenga
  // siempre el mismo tamaño relativo, sin importar la resolución del original.
  const resized = await load(buffer, options.maxPixels)
    .resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true })
    .toBuffer();

  let pipeline = sharp(resized);
  if (options.isPaid) {
    pipeline =
      options.previewStyle === 'blur'
        ? pipeline.blur(Math.max(8, maxSide / 40))
        : pipeline.composite([
            { input: await scaledWatermark(resized), tile: true, blend: 'over' },
          ]);
  }
  return pipeline.webp({ quality: 80 }).toBuffer();
}

/**
 * Ajusta el tile de la marca de agua a la imagen: más o menos la mitad del ancho
 * (así se repite varias veces) y nunca más grande que la imagen (Sharp lo exige).
 */
async function scaledWatermark(base: Buffer): Promise<Buffer> {
  const { width, height } = await sharp(base).metadata();
  const tileWidth = Math.min(width, Math.round(Math.min(520, Math.max(200, width * 0.55))));
  return sharp(WATERMARK_TILE).resize({ width: tileWidth, height, fit: 'inside' }).png().toBuffer();
}

/** Valida y procesa una imagen subida. Lanza InvalidImageError si no es válida. */
export async function processUpload(
  buffer: Buffer,
  options: ProcessingOptions,
): Promise<ProcessedImage> {
  const mimeType = await detectImageType(buffer);
  if (!mimeType) throw new InvalidImageError('Solo se aceptan imágenes JPG, PNG o WebP');

  try {
    const [{ data: original, info }, versions] = await Promise.all([
      encodeOriginal(load(buffer, options.maxPixels), mimeType),
      renderPublicVersions(buffer, options),
    ]);

    return {
      mimeType,
      extension: EXTENSION_BY_MIME[mimeType],
      width: info.width,
      height: info.height,
      original,
      ...versions,
    };
  } catch (error) {
    // El tipo ya se validó: si Sharp falla es porque el archivo está dañado o excede el límite.
    throw new InvalidImageError('La imagen está dañada o es demasiado grande', { cause: error });
  }
}

/**
 * Regenera miniatura y vista previa desde el original guardado.
 * Se usa cuando una imagen pasa de gratis a pago (o al revés): las versiones públicas
 * tienen que ganar (o perder) la marca de agua.
 */
export async function renderPublicVersions(
  original: Buffer,
  options: ProcessingOptions,
): Promise<PublicVersions> {
  const [preview, thumb, cleanThumb] = await Promise.all([
    encodePublicVersion(original, options.isPaid ? SIZES.previewPaid : SIZES.previewFree, options),
    encodePublicVersion(original, SIZES.thumb, options),
    options.isPaid
      ? encodePublicVersion(original, SIZES.thumb, { ...options, isPaid: false })
      : Promise.resolve(null),
  ]);
  return { preview, thumb, cleanThumb };
}

/** Avatar cuadrado o portada apaisada del creador (WebP, sin metadatos). */
export async function processProfileImage(
  buffer: Buffer,
  kind: 'avatar' | 'cover',
  maxPixels: number,
): Promise<Buffer> {
  if (!(await detectImageType(buffer))) {
    throw new InvalidImageError('Solo se aceptan imágenes JPG, PNG o WebP');
  }
  const size = kind === 'avatar' ? { width: 400, height: 400 } : { width: 1600, height: 600 };
  try {
    return await load(buffer, maxPixels)
      .resize({ ...size, fit: 'cover', position: 'attention' })
      .webp({ quality: 85 })
      .toBuffer();
  } catch (error) {
    throw new InvalidImageError('La imagen está dañada o es demasiado grande', { cause: error });
  }
}

/** Lado más largo de las fotos de la web (inicio, ingreso). */
const SITE_IMAGE_MAX_SIDE = 2400;

/**
 * Foto que el dueño pone en la web: WebP de hasta 2400 px, sin metadatos y SIN marca de agua
 * (es publicidad del propio sitio, se sirve pública).
 */
export async function processSiteImage(
  buffer: Buffer,
  maxPixels: number,
): Promise<{ body: Buffer; width: number; height: number }> {
  if (!(await detectImageType(buffer))) {
    throw new InvalidImageError('Solo se aceptan imágenes JPG, PNG o WebP');
  }
  try {
    const { data, info } = await load(buffer, maxPixels)
      .resize({
        width: SITE_IMAGE_MAX_SIDE,
        height: SITE_IMAGE_MAX_SIDE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    return { body: data, width: info.width, height: info.height };
  } catch (error) {
    throw new InvalidImageError('La imagen está dañada o es demasiado grande', { cause: error });
  }
}
