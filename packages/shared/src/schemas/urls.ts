import { z } from 'zod';

/**
 * URL que la web puede poner en un `href`, un `src` o `location`: una ruta del mismo sitio
 * ("/api/local-storage/…", nunca "//otro-sitio") o una URL absoluta http(s).
 * Así un `javascript:` o `data:` nunca llega al navegador, aunque venga de una pasarela.
 */
export const safeUrlSchema = z.string().refine(isSafeUrl, { error: 'URL no permitida' });

/** "/ruta" (no "//host" ni "/\\host") o "http(s)://host…", sin espacios. */
const SAFE_URL = /^(?:\/(?![/\\])|https?:\/\/[^\s/?#\\@]+(?:[/?#]|$))\S*$/i;

function isSafeUrl(value: string): boolean {
  return SAFE_URL.test(value);
}
