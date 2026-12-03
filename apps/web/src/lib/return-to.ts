import { safeNextPath } from './forms';

const KEY = 'returnTo';

/** Enlace a una foto dentro del perfil (abre el visor en esa foto). */
export function photoPath(handle: string, imageId: string): string {
  return `/c/${encodeURIComponent(handle)}?foto=${encodeURIComponent(imageId)}`;
}

/**
 * Antes de ir a la pasarela de pago se guarda a dónde volver (p. ej. la foto que se quería
 * desbloquear). Solo rutas internas: nunca redirige a otro sitio.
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
