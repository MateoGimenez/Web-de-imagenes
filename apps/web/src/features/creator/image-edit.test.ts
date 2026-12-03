import { describe, expect, it } from 'vitest';
import { buildImageUpdate } from './image-edit';

const paid = { title: 'Gol', description: null, isPaid: true, priceCoins: 25 };
const free = { title: 'Gol', description: 'Primer tiempo', isPaid: false, priceCoins: null };

describe('buildImageUpdate', () => {
  it('sin cambios no manda nada', () => {
    expect(
      buildImageUpdate(paid, { title: ' Gol ', description: '', isPaid: true, price: '25' }),
    ).toEqual({
      ok: true,
      input: {},
    });
  });

  it('manda solo lo que cambió', () => {
    expect(
      buildImageUpdate(paid, { title: 'Golazo', description: 'Final', isPaid: true, price: '30' }),
    ).toEqual({ ok: true, input: { title: 'Golazo', description: 'Final', priceCoins: 30 } });
  });

  it('pasar a pago exige un precio entero positivo', () => {
    expect(
      buildImageUpdate(free, {
        title: 'Gol',
        description: 'Primer tiempo',
        isPaid: true,
        price: '10',
      }),
    ).toEqual({
      ok: true,
      input: { isPaid: true, priceCoins: 10 },
    });
    for (const price of ['', '0', '-3', '2.5', 'diez']) {
      const result = buildImageUpdate(free, { title: 'Gol', description: '', isPaid: true, price });
      expect(result.ok).toBe(false);
    }
  });

  it('hacerla gratis y borrar la descripción', () => {
    expect(
      buildImageUpdate(free, { title: 'Gol', description: '  ', isPaid: false, price: '' }),
    ).toEqual({
      ok: true,
      input: { description: null },
    });
    expect(
      buildImageUpdate(paid, { title: 'Gol', description: '', isPaid: false, price: '25' }),
    ).toEqual({
      ok: true,
      input: { isPaid: false },
    });
  });

  it('valida el título', () => {
    const result = buildImageUpdate(paid, {
      title: '   ',
      description: '',
      isPaid: true,
      price: '25',
    });
    expect(result).toEqual({ ok: false, errors: { title: 'Poné un título' } });
  });
});
