import { describe, expect, it } from 'vitest';
import { orderCode } from './order-code';

describe('orderCode', () => {
  it('usa los últimos 8 caracteres del id en mayúsculas', () => {
    expect(orderCode('0b6f1c2e-1d3a-4c5b-9e8f-7a6b5c4d3e2f')).toBe('5C4D3E2F');
  });
});
