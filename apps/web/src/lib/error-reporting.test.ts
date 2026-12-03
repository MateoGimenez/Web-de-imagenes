import type { ClientErrorReport } from '@app/shared';
import { describe, expect, it } from 'vitest';
import { ApiError } from './api-client';
import { buildReport, createClientErrorReporter } from './error-reporting';

describe('buildReport', () => {
  it('arma el reporte con el mensaje, el stack y la ruta', () => {
    const error = new TypeError('x is undefined');
    const report = buildReport(error, 'error', '/c/club');
    expect(report).toMatchObject({ kind: 'error', message: 'x is undefined', path: '/c/club' });
    expect(report?.stack).toContain('x is undefined');
  });

  it('no reporta errores esperados de la API (< 500), sí los 500', () => {
    expect(buildReport(new ApiError(401, 'UNAUTHORIZED', 'Iniciá sesión'), 'error', '/')).toBe(
      undefined,
    );
    expect(buildReport(new ApiError(500, 'INTERNAL_ERROR', 'Error interno'), 'error', '/')).toEqual(
      expect.objectContaining({ message: 'Error interno' }),
    );
  });

  it('ignora el ruido de extensiones y avisos benignos', () => {
    expect(buildReport('ResizeObserver loop limit exceeded', 'error', '/')).toBeUndefined();
    expect(buildReport('Script error.', 'error', '/')).toBeUndefined();
    const fromExtension = new Error('boom');
    fromExtension.stack = 'Error: boom\n    at chrome-extension://abc/content.js:1:1';
    expect(buildReport(fromExtension, 'error', '/')).toBeUndefined();
  });

  it('recorta textos largos y usa "/" si no hay ruta', () => {
    const report = buildReport('a'.repeat(900), 'unhandledrejection', '');
    expect(report?.message).toHaveLength(500);
    expect(report?.path).toBe('/');
  });
});

describe('createClientErrorReporter', () => {
  it('no repite el mismo error y manda como mucho 5 por página', () => {
    const sent: ClientErrorReport[] = [];
    const report = createClientErrorReporter((r) => {
      sent.push(r);
      return Promise.resolve();
    });

    report(new Error('uno'), 'error', '/');
    report(new Error('uno'), 'error', '/');
    for (let i = 0; i < 10; i++) report(new Error(`error ${String(i)}`), 'error', '/');

    expect(sent).toHaveLength(5);
    expect(sent[0]?.message).toBe('uno');
  });

  it('si el envío falla no rompe nada', () => {
    const report = createClientErrorReporter(() => Promise.reject(new Error('sin red')));
    expect(() => {
      report(new Error('x'), 'error', '/');
    }).not.toThrow();
  });
});
