import { describe, expect, it } from 'vitest';
import { clientErrorReportSchema } from './monitoring.js';

const valid = { kind: 'error', message: 'x is undefined', path: '/c/fotos' } as const;

describe('clientErrorReportSchema', () => {
  it('acepta un reporte con la ruta de la página', () => {
    expect(clientErrorReportSchema.parse(valid)).toEqual(valid);
  });

  it('rechaza rutas con query o hash (pueden traer tokens)', () => {
    for (const path of ['/restablecer-clave?token=abc', '/a#b', 'https://otro.com/', '']) {
      expect(clientErrorReportSchema.safeParse({ ...valid, path }).success).toBe(false);
    }
  });

  it('limita el tamaño del mensaje y del stack', () => {
    expect(clientErrorReportSchema.safeParse({ ...valid, message: 'a'.repeat(501) }).success).toBe(
      false,
    );
    expect(clientErrorReportSchema.safeParse({ ...valid, stack: 'a'.repeat(4001) }).success).toBe(
      false,
    );
    expect(clientErrorReportSchema.safeParse({ ...valid, kind: 'otro' }).success).toBe(false);
  });
});
