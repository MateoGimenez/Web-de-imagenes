import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@app/shared';
import { createApp } from './app.js';

const ALLOWED_ORIGIN = 'http://localhost:5173';

function buildApp(databaseUp = true) {
  return createApp({
    env: { WEB_ORIGINS: [ALLOWED_ORIGIN] },
    logger: pino({ level: 'silent' }),
    checkDatabase: () => Promise.resolve(databaseUp),
  });
}

describe('GET /api/health', () => {
  it('responde 200 cuando la base está arriba', async () => {
    const res = await request(buildApp(true)).get('/api/health');

    expect(res.status).toBe(200);
    expect(healthResponseSchema.parse(res.body)).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('responde 503 cuando la base está caída', async () => {
    const res = await request(buildApp(false)).get('/api/health');

    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: 'degraded', database: 'down' });
  });
});

describe('seguridad base', () => {
  it('envía cabeceras de Helmet y oculta X-Powered-By', async () => {
    const res = await request(buildApp()).get('/api/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('permite CORS solo a orígenes de la lista blanca', async () => {
    const allowed = await request(buildApp()).get('/api/health').set('Origin', ALLOWED_ORIGIN);
    const blocked = await request(buildApp())
      .get('/api/health')
      .set('Origin', 'https://sitio-malicioso.com');

    expect(allowed.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('devuelve 404 en JSON para rutas desconocidas', async () => {
    const res = await request(buildApp()).get('/api/no-existe');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Recurso no encontrado' } });
  });

  it('devuelve 400 sin detalles internos ante JSON mal formado', async () => {
    const res = await request(buildApp())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"roto":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'BAD_REQUEST', message: 'Petición inválida' } });
  });
});
