import { describe, expect, it } from 'vitest';
import { DEFAULT_RATE_LIMITS, scaleRateLimits } from './app-config.js';

describe('scaleRateLimits', () => {
  it('multiplica cada límite y deja igual la ventana', () => {
    const scaled = scaleRateLimits(DEFAULT_RATE_LIMITS, 10);
    expect(scaled.registerPerIp).toEqual({
      windowMs: DEFAULT_RATE_LIMITS.registerPerIp.windowMs,
      limit: DEFAULT_RATE_LIMITS.registerPerIp.limit * 10,
    });
    expect(Object.keys(scaled)).toEqual(Object.keys(DEFAULT_RATE_LIMITS));
  });

  it('con 1 quedan los límites reales', () => {
    expect(scaleRateLimits(DEFAULT_RATE_LIMITS, 1)).toEqual(DEFAULT_RATE_LIMITS);
  });
});
