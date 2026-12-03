import { useSyncExternalStore } from 'react';

/**
 * Cantidad de columnas que tiene una grilla responsive según el ancho de la pantalla,
 * para escalonar la aparición fila por fila. Los cortes son los de Tailwind:
 * `breakpoints` va de mayor a menor, p. ej. [[1280, 4], [768, 3]] con `base` 2.
 */
export function useGridColumns(breakpoints: readonly (readonly [number, number])[], base: number) {
  const queries = breakpoints.map(([px]) => `(min-width: ${String(px)}px)`);
  return useSyncExternalStore(
    (onChange) => {
      const lists = queries.map((q) => window.matchMedia(q));
      for (const list of lists) list.addEventListener('change', onChange);
      return () => {
        for (const list of lists) list.removeEventListener('change', onChange);
      };
    },
    () => {
      const index = queries.findIndex((q) => window.matchMedia(q).matches);
      return index === -1 ? base : (breakpoints[index]?.[1] ?? base);
    },
    () => base,
  );
}
