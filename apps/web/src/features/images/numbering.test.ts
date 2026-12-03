import { describe, expect, it } from 'vitest';
import { formatPhotoNumber, photoNumber } from './numbering';

describe('numeración de fotos', () => {
  it('la más vieja es la Nº 1 (la lista viene de la más nueva a la más vieja)', () => {
    expect(photoNumber(48, 0)).toBe(48);
    expect(photoNumber(48, 47)).toBe(1);
  });

  it('nunca da cero ni negativos aunque el total esté desactualizado', () => {
    expect(photoNumber(3, 5)).toBe(1);
    expect(photoNumber(0, 0)).toBe(1);
  });

  it('formatea con dos dígitos', () => {
    expect(formatPhotoNumber(7)).toBe('07');
    expect(formatPhotoNumber(120)).toBe('120');
  });
});
