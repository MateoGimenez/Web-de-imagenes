import { ApiError } from '../../lib/api-client';
import { imagesApi } from '../images/images-api';

/** Lo mínimo de una foto para bajar su original. */
export interface DownloadTarget {
  id: string;
  title: string;
}

/** Cuánto esperar si el servidor dice que pedimos demasiados originales seguidos (30 por minuto). */
const RATE_LIMIT_WAIT_MS = 20_000;
const RATE_LIMIT_RETRIES = 3;

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/tiff': 'tif',
};

/**
 * Nombre de archivo legible y seguro en cualquier sistema: "fiesta-de-egresados-07-la-entrada".
 * Sin tildes, sin espacios, sin caracteres raros, y no muy largo.
 */
export function downloadFileName(title: string, prefix?: string): string {
  const slug = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  const base = [prefix, title]
    .filter(Boolean)
    .map((part) => slug(part ?? ''))
    .join('-');
  return base.slice(0, 80).replace(/-+$/g, '') || 'foto';
}

/** Extensión a partir del tipo del archivo (jpg si no se reconoce). */
export function extensionFor(mimeType: string): string {
  return EXTENSIONS[mimeType.split(';')[0]?.trim().toLowerCase() ?? ''] ?? 'jpg';
}

/** El navegador no pudo bajar el archivo directo (p. ej. el storage no permite leerlo desde acá). */
export class DownloadBlockedError extends Error {
  constructor() {
    super('No pudimos descargar el archivo directo.');
    this.name = 'DownloadBlockedError';
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason as Error);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(signal?.reason as Error);
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Pide la URL firmada del original; si el servidor frena por límite, espera y reintenta. */
async function originalUrl(
  imageId: string,
  signal?: AbortSignal,
  onWait?: () => void,
): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      return (await imagesApi.originalUrl(imageId)).url;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 429 || attempt >= RATE_LIMIT_RETRIES) {
        throw error;
      }
      onWait?.();
      await sleep(RATE_LIMIT_WAIT_MS, signal);
    }
  }
}

/** Guarda un archivo en la carpeta de descargas con el nombre elegido. */
function saveBlob(blob: Blob, fileName: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Se libera después: si se revoca enseguida, algunos navegadores cortan la descarga.
  setTimeout(() => {
    URL.revokeObjectURL(href);
  }, 60_000);
}

/**
 * Descarga el original (sin marca de agua) como archivo, con un nombre legible.
 * Se baja con fetch para poder ponerle nombre: un enlace directo abriría la foto en el navegador.
 * Si el archivo no se puede leer desde la web, tira DownloadBlockedError (la UI ofrece abrirlo).
 */
export async function downloadOriginal(
  target: DownloadTarget,
  options: {
    prefix?: string | undefined;
    signal?: AbortSignal | undefined;
    onWait?: (() => void) | undefined;
  } = {},
): Promise<void> {
  const { prefix, signal, onWait } = options;
  const url = await originalUrl(target.id, signal, onWait);
  let response: Response;
  try {
    response = await fetch(url, { signal: signal ?? null, credentials: 'same-origin' });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new DownloadBlockedError();
  }
  if (!response.ok) throw new DownloadBlockedError();
  const blob = await response.blob();
  saveBlob(blob, `${downloadFileName(target.title, prefix)}.${extensionFor(blob.type)}`);
}
