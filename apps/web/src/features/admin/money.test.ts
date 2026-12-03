import { describe, expect, it } from 'vitest';
import { centsToMoneyInput, parseMoneyToCents } from './money';

describe('parseMoneyToCents', () => {
  it.each([
    ['1500', 150_000],
    ['1500,5', 150_050],
    ['1500,50', 150_050],
    ['1.500', 150_000],
    ['1.500,99', 150_099],
    ['12.345.678,01', 1_234_567_801],
    [' 0,10 ', 10],
    ['0', 0],
  ])('"%s" → %i centavos', (text, cents) => {
    expect(parseMoneyToCents(text)).toBe(cents);
  });

  it.each(['', 'abc', '1500.50', '1,500', '15,005', '-10', '1.50', '1..500', '1e3'])(
    'rechaza "%s"',
    (text) => {
      expect(parseMoneyToCents(text)).toBeNull();
    },
  );

  it('el resultado siempre es entero (sin errores de coma flotante)', () => {
    expect(parseMoneyToCents('0,29')).toBe(29);
    expect(parseMoneyToCents('1,15')).toBe(115);
  });
});

describe('centsToMoneyInput', () => {
  it('ida y vuelta', () => {
    for (const cents of [0, 5, 99, 100, 150_050, 1_234_567_801]) {
      expect(parseMoneyToCents(centsToMoneyInput(cents))).toBe(cents);
    }
  });

  it('sin decimales cuando son pesos enteros', () => {
    expect(centsToMoneyInput(150_000)).toBe('1500');
    expect(centsToMoneyInput(150_005)).toBe('1500,05');
  });
});
