/** Índice siguiente/anterior del visor, sin salirse de la lista. */
export function stepIndex(index: number, delta: -1 | 1, length: number): number {
  if (length === 0) return 0;
  return Math.min(Math.max(index + delta, 0), length - 1);
}

/** Cuándo pedir la próxima página: al llegar a las últimas 3 fotos cargadas. */
export function shouldPrefetchMore(index: number, length: number, hasMore: boolean): boolean {
  return hasMore && index >= length - 3;
}

/** Un deslizamiento horizontal "cuenta" si recorre más de 50 px y es más horizontal que vertical. */
export function swipeDirection(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}
