import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

/**
 * Tema claro / oscuro. La primera elección la hace /theme-init.js antes de pintar (misma clave
 * y mismos valores que acá); este módulo lo mantiene al día y lo cambia desde el encabezado.
 * Sin elección guardada se sigue al sistema, también si el sistema cambia con la página abierta.
 */
export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme';
const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)');

function stored(): Theme | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function current(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

const listeners = new Set<() => void>();

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = systemDark();
  const onSystem = () => {
    if (!stored()) apply(media.matches ? 'dark' : 'light');
  };
  media.addEventListener('change', onSystem);
  return () => {
    listeners.delete(listener);
    media.removeEventListener('change', onSystem);
  };
}

/**
 * Cambia el tema y lo guarda. Si el navegador tiene View Transitions (y no se pidió reducir el
 * movimiento), la sala nueva se abre en círculo desde `origin` (el botón que se tocó).
 */
export function setTheme(theme: Theme, origin?: { x: number; y: number }) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Sin almacenamiento: el cambio vale para esta visita.
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!('startViewTransition' in document) || reduced) {
    apply(theme);
    return;
  }
  const root = document.documentElement;
  if (origin) {
    root.style.setProperty('--theme-x', `${String(origin.x)}px`);
    root.style.setProperty('--theme-y', `${String(origin.y)}px`);
  }
  document.startViewTransition(() => {
    // La captura "nueva" tiene que salir con el tema ya aplicado en React también.
    flushSync(() => {
      apply(theme);
    });
  });
}

/** El tema en uso (se re-renderiza al cambiar). */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current, () => 'light');
}
