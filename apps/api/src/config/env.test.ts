import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const validEnv = {
  DATABASE_URL: 'postgresql://app:app@localhost:5432/imagenes',
  WEB_ORIGINS: 'http://localhost:5173, https://ejemplo.com',
  APP_URL: 'http://localhost:5173/',
  SESSION_SECRET: 'x'.repeat(32),
};

describe('loadEnv', () => {
  it('aplica valores por defecto, separa los orígenes y quita la barra final de APP_URL', () => {
    const env = loadEnv(validEnv);

    expect(env.API_PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.WEB_ORIGINS).toEqual(['http://localhost:5173', 'https://ejemplo.com']);
    expect(env.APP_URL).toBe('http://localhost:5173');
    expect(env.SMTP_SECURE).toBe(false);
  });

  it('falla si falta DATABASE_URL', () => {
    const { DATABASE_URL: _omit, ...rest } = validEnv;
    expect(() => loadEnv(rest)).toThrow(/DATABASE_URL/);
  });

  it('falla si un origen de CORS no es una URL http(s)', () => {
    expect(() => loadEnv({ ...validEnv, WEB_ORIGINS: 'javascript:alert(1)' })).toThrow(
      /WEB_ORIGINS/,
    );
  });

  it('falla si la base no es Postgres', () => {
    expect(() => loadEnv({ ...validEnv, DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('exige un SESSION_SECRET de al menos 32 caracteres', () => {
    expect(() => loadEnv({ ...validEnv, SESSION_SECRET: 'corto' })).toThrow(/SESSION_SECRET/);
  });

  it('en producción exige HTTPS y emails por SMTP', () => {
    expect(() =>
      loadEnv({ ...validEnv, NODE_ENV: 'production', APP_URL: 'http://ejemplo.com' }),
    ).toThrow(/APP_URL/);
    expect(() =>
      loadEnv({
        ...validEnv,
        NODE_ENV: 'production',
        APP_URL: 'https://ejemplo.com',
        MAIL_TRANSPORT: 'console',
      }),
    ).toThrow(/MAIL_TRANSPORT/);
  });
});
