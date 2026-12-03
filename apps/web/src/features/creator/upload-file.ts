import { ALLOWED_IMAGE_MIME_TYPES } from '@app/shared';

/** Tamaño máximo: sale de MAX_UPLOAD_MB del `.env` (ver vite.config.ts); la API lo vuelve a validar. */
export const MAX_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB ?? 15);

/** Error para mostrar si el archivo no sirve, o null si está bien. */
export function validateImageFile(
  file: Pick<File, 'type' | 'size'>,
  maxMb: number = MAX_UPLOAD_MB,
): string | null {
  if (!(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return 'Solo JPG, PNG o WebP.';
  }
  if (file.size > maxMb * 1024 * 1024) return `La imagen pesa más de ${maxMb} MB.`;
  return null;
}

/** Título sugerido a partir del nombre del archivo: "final_copa-2026.jpg" → "final copa 2026". */
export function titleFromFilename(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}
