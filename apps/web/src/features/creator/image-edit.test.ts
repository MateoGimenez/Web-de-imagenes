import { describe, expect, it } from 'vitest';
import { buildImageUpdate, currentPricing } from './image-edit';

const custom = { title: 'Gol', description: null, isPaid: true, customPriceCents: 250_000 };
const event = { title: 'Gol', description: null, isPaid: true, customPriceCents: null };
const free = { title: 'Gol', description: 'Primer tiempo', isPaid: false, customPriceCents: null };

const values = (over: Partial<Parameters<typeof buildImageUpdate>[1]> = {}) => ({
  title: 'Gol',
  description: '',
  pricing: 'custom' as const,
  price: '2500',
  ...over,
});

describe('currentPricing', () => {
  it('distingue gratis, del evento y propio', () => {
    expect(currentPricing(free)).toBe('free');
    expect(currentPricing(event)).toBe('event');
    expect(currentPricing(custom)).toBe('custom');
  });
});

describe('buildImageUpdate', () => {
  it('sin cambios no manda nada', () => {
    expect(buildImageUpdate(custom, values({ title: ' Gol ' }))).toEqual({ ok: true, input: {} });
    expect(buildImageUpdate(event, values({ pricing: 'event', price: '' }))).toEqual({
      ok: true,
      input: {},
    });
  });

  it('manda solo lo que cambió (precio en centavos)', () => {
    expect(
      buildImageUpdate(custom, values({ title: 'Golazo', description: 'Final', price: '3.000' })),
    ).toEqual({
      ok: true,
      input: { title: 'Golazo', description: 'Final', priceCents: 300_000 },
    });
  });

  it('volver al precio del evento manda priceCents null', () => {
    expect(buildImageUpdate(custom, values({ pricing: 'event' }))).toEqual({
      ok: true,
      input: { priceCents: null },
    });
  });

  it('pasar de gratis a pago', () => {
    expect(
      buildImageUpdate(free, values({ description: 'Primer tiempo', pricing: 'event' })),
    ).toEqual({ ok: true, input: { isPaid: true } });
    expect(
      buildImageUpdate(free, values({ description: 'Primer tiempo', price: '1500,50' })),
    ).toEqual({ ok: true, input: { isPaid: true, priceCents: 150_050 } });
  });

  it('rechaza precios mal escritos', () => {
    for (const price of ['', '0', '-3', 'diez', '2,555']) {
      expect(buildImageUpdate(free, values({ price })).ok).toBe(false);
    }
  });

  it('hacerla gratis y borrar la descripción', () => {
    expect(
      buildImageUpdate(free, values({ description: '  ', pricing: 'free', price: '' })),
    ).toEqual({ ok: true, input: { description: null } });
    expect(buildImageUpdate(custom, values({ pricing: 'free' }))).toEqual({
      ok: true,
      input: { isPaid: false },
    });
  });

  it('valida el título', () => {
    expect(buildImageUpdate(custom, values({ title: '   ' }))).toEqual({
      ok: false,
      errors: { title: 'Poné un título' },
    });
  });
});
