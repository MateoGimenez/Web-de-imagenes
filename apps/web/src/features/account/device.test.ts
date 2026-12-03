import { describe, expect, it } from 'vitest';
import { describeDevice, formatLastSeen } from './device';

describe('describeDevice', () => {
  it.each([
    [
      'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
      'Chrome en Android',
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      'Safari en iPhone',
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
      'Edge en Windows',
    ],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:132.0) Gecko/20100101 Firefox/132.0',
      'Firefox en Mac',
    ],
    ['curl/8.5.0', 'Dispositivo desconocido'],
    [null, 'Dispositivo desconocido'],
  ])('%s → %s', (userAgent, expected) => {
    expect(describeDevice(userAgent)).toBe(expected);
  });
});

describe('formatLastSeen', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it('dice "ahora" con menos de un minuto y usa la unidad más cómoda', () => {
    expect(formatLastSeen(ago(20_000), now)).toBe('ahora');
    expect(formatLastSeen(ago(5 * 60_000), now)).toBe('hace 5 minutos');
    expect(formatLastSeen(ago(3 * 3_600_000), now)).toBe('hace 3 horas');
    expect(formatLastSeen(ago(86_400_000), now)).toBe('ayer');
    expect(formatLastSeen(ago(4 * 86_400_000), now)).toBe('hace 4 días');
  });
});
