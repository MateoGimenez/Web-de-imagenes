import { describe, expect, it } from 'vitest';
import { isOnCdn } from './image-mapper.js';
import { shouldBeOnCdn } from './preview-cdn.service.js';

const visiblePaid = {
  isPaid: true,
  status: 'PUBLISHED',
  creatorActive: true,
  thumbKey: 'thumbs/c/a.webp',
  previewKey: 'previews/c/a.webp',
};

describe('shouldBeOnCdn', () => {
  it('solo fotos de pago, publicadas, de creadores activos y con el CDN publicando', () => {
    expect(shouldBeOnCdn(visiblePaid, true)).toBe(true);
    expect(shouldBeOnCdn(visiblePaid, false)).toBe(false);
    expect(shouldBeOnCdn({ ...visiblePaid, isPaid: false }, true)).toBe(false);
    expect(shouldBeOnCdn({ ...visiblePaid, status: 'HIDDEN' }, true)).toBe(false);
    expect(shouldBeOnCdn({ ...visiblePaid, status: 'REMOVED' }, true)).toBe(false);
    expect(shouldBeOnCdn({ ...visiblePaid, creatorActive: false }, true)).toBe(false);
    expect(shouldBeOnCdn({ ...visiblePaid, previewKey: null }, true)).toBe(false);
  });
});

describe('isOnCdn', () => {
  const row = {
    cdnPreviews: true,
    isPaid: true,
    thumbKey: 'thumbs/c/a.webp',
    previewKey: 'previews/c/a.webp',
    cleanThumbKey: 'cleanthumbs/c/a.webp',
  };

  it('la miniatura y la vista previa protegidas sí', () => {
    expect(isOnCdn(row, row.thumbKey)).toBe(true);
    expect(isOnCdn(row, row.previewKey)).toBe(true);
  });

  it('la miniatura limpia y cualquier otra clave (el original) nunca', () => {
    expect(isOnCdn(row, row.cleanThumbKey)).toBe(false);
    expect(isOnCdn(row, 'originals/c/a.jpg')).toBe(false);
    // Aunque por error la limpia coincidiera con la miniatura pública.
    expect(isOnCdn({ ...row, cleanThumbKey: row.thumbKey }, row.thumbKey)).toBe(false);
  });

  it('sin la marca o si la foto es gratis, no', () => {
    expect(isOnCdn({ ...row, cdnPreviews: false }, row.thumbKey)).toBe(false);
    expect(isOnCdn({ ...row, isPaid: false }, row.thumbKey)).toBe(false);
  });
});
