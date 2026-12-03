import { describe, expect, it } from 'vitest';
import { queryString } from './query';

describe('queryString', () => {
  it('saltea vacíos, false y undefined', () => {
    expect(queryString({ status: undefined, q: '', reported: false, cursor: null })).toBe('');
  });

  it('codifica los valores', () => {
    expect(queryString({ q: 'ana@x.com', reported: true, limit: 30 })).toBe(
      '?q=ana%40x.com&reported=true&limit=30',
    );
  });
});
