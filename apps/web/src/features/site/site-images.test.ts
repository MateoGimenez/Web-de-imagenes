import type { SiteImage } from '@app/shared';
import { describe, expect, it } from 'vitest';
import type { StockPhoto } from '../../config/stock-photos';
import { tiersSentence, tierLabel } from './discounts';
import { imagesForSlot, photosForSlot } from './site-images';

const image = (over: Partial<SiteImage>): SiteImage => ({
  id: '00000000-0000-4000-8000-000000000001',
  slot: 'wall',
  url: 'https://example.com/a.webp',
  alt: 'Foto',
  label: null,
  sortOrder: 0,
  width: 1600,
  height: 1067,
  ...over,
});

const stock: StockPhoto = {
  src: 'https://example.com/stock.jpg',
  source: 'https://example.com',
  author: 'Alguien',
  sport: 'Rugby',
  alt: 'Scrum',
  orientation: 'h',
};

describe('photosForSlot', () => {
  it('mientras carga no muestra nada (ni las de muestra)', () => {
    expect(photosForSlot(undefined, 'wall', [stock])).toEqual([]);
  });

  it('sin fotos del dueño en ese lugar usa las de muestra', () => {
    const shown = photosForSlot([image({ slot: 'sport' })], 'wall', [stock]);
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({ src: stock.src, illustrative: true, label: 'Rugby' });
  });

  it('con fotos del dueño usa solo esas, en su orden', () => {
    const a = image({ id: '00000000-0000-4000-8000-00000000000a', sortOrder: 2, label: 'B' });
    const b = image({ id: '00000000-0000-4000-8000-00000000000b', sortOrder: 1, label: 'A' });
    const shown = photosForSlot([a, b], 'wall', [stock]);
    expect(shown.map((p) => p.label)).toEqual(['A', 'B']);
    expect(shown.every((p) => !p.illustrative)).toBe(true);
  });

  it('imagesForSlot filtra por lugar', () => {
    expect(imagesForSlot([image({ slot: 'auth' }), image({ slot: 'wall' })], 'auth')).toHaveLength(
      1,
    );
  });
});

describe('descuentos', () => {
  it('arma la frase', () => {
    expect(tiersSentence([])).toBeNull();
    expect(tierLabel({ minPhotos: 3, percent: 10 })).toBe('10 % menos desde 3 fotos');
    expect(
      tiersSentence([
        { minPhotos: 6, percent: 20 },
        { minPhotos: 3, percent: 10 },
      ]),
    ).toBe('10 % menos desde 3 fotos y 20 % menos desde 6');
  });
});
