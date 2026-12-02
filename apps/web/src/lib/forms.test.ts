import { describe, expect, it } from 'vitest';
import { safeNextPath } from './forms';

describe('safeNextPath', () => {
  it('acepta rutas internas', () => {
    expect(safeNextPath('/cuenta')).toBe('/cuenta');
    expect(safeNextPath('/c/ana?x=1')).toBe('/c/ana?x=1');
  });

  it('rechaza destinos externos o vacíos', () => {
    expect(safeNextPath(null)).toBe('/');
    expect(safeNextPath('https://malo.com')).toBe('/');
    expect(safeNextPath('//malo.com')).toBe('/');
    expect(safeNextPath('/\\malo.com')).toBe('/');
    expect(safeNextPath('javascript:alert(1)')).toBe('/');
  });
});
