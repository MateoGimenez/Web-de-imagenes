import { safeNextPath } from './forms';

const KEY = 'returnTo';

/**
 * Antes de ir a Mercado Pago se guarda a dónde volver (el evento donde se armó el carrito), para
 * ofrecer "Seguir viendo el evento" en el resultado. Solo rutas internas: nunca a otro sitio.
 */
export function saveReturnTo(path: string, storage: Storage = sessionStorage): void {
  const safe = safeNextPath(path);
  if (safe !== '/') storage.setItem(KEY, safe);
}

/** Lee la ruta guardada (sin borrarla: la página de resultado puede recargarse). */
export function peekReturnTo(storage: Storage = sessionStorage): string | null {
  const value = storage.getItem(KEY);
  if (value === null) return null;
  const safe = safeNextPath(value);
  return safe === '/' ? null : safe;
}

export function clearReturnTo(storage: Storage = sessionStorage): void {
  storage.removeItem(KEY);
}
