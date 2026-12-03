import { describe, expect, it } from 'vitest';
import { safeUrlSchema } from './urls.js';

describe('safeUrlSchema', () => {
  it.each([
    '/api/local-storage/previews/a/b.webp?exp=1&sig=x',
    'https://bucket.r2.cloudflarestorage.com/originals/a.jpg?X-Amz-Signature=abc',
    'http://localhost:5173/pagos/prueba/123',
    'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=1',
  ])('acepta %s', (url) => {
    expect(safeUrlSchema.safeParse(url).success).toBe(true);
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '//sitio-malicioso.com/x',
    '/\\sitio-malicioso.com',
    'ftp://archivo',
    'no es una url',
    '',
  ])('rechaza %s', (url) => {
    expect(safeUrlSchema.safeParse(url).success).toBe(false);
  });
});
