import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

const validEnv = {
  DATABASE_URL: 'postgresql://app:app@localhost:5432/imagenes',
  WEB_ORIGINS: 'http://localhost:5173, https://ejemplo.com',
};

describe('loadEnv', () => {
  it('aplica valores por defecto y separa los orígenes', () => {
    const env = loadEnv(validEnv);

    expect(env.API_PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.WEB_ORIGINS).toEqual(['http://localhost:5173', 'https://ejemplo.com']);
  });

  it('falla si falta DATABASE_URL', () => {
    expect(() => loadEnv({ WEB_ORIGINS: validEnv.WEB_ORIGINS })).toThrow(/DATABASE_URL/);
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
});
