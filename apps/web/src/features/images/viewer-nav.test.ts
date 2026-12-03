import { describe, expect, it } from 'vitest';
import { shouldPrefetchMore, stepIndex, swipeDirection } from './viewer-nav';

describe('navegación del visor', () => {
  it('avanza y retrocede sin salirse de la lista', () => {
    expect(stepIndex(0, 1, 3)).toBe(1);
    expect(stepIndex(2, 1, 3)).toBe(2);
    expect(stepIndex(0, -1, 3)).toBe(0);
    expect(stepIndex(0, 1, 0)).toBe(0);
  });

  it('pide más fotos cerca del final, solo si hay más', () => {
    expect(shouldPrefetchMore(21, 24, true)).toBe(true);
    expect(shouldPrefetchMore(10, 24, true)).toBe(false);
    expect(shouldPrefetchMore(23, 24, false)).toBe(false);
  });

  it('interpreta el deslizamiento', () => {
    expect(swipeDirection(-80, 10)).toBe(1); // hacia la izquierda = siguiente
    expect(swipeDirection(80, 10)).toBe(-1);
    expect(swipeDirection(30, 0)).toBe(0); // muy corto
    expect(swipeDirection(-80, 90)).toBe(0); // más vertical que horizontal
  });
});
