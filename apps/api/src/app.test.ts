import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@app/shared';
import { createTestApp, TEST_ORIGIN } from '../test/helpers.js';

describe('GET /api/health', () => {
  it('responde 200 cuando la base está arriba (consulta real a Postgres)', async () => {
    const { app } = createTestApp();
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(healthResponseSchema.parse(res.body)).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('responde 503 cuando la base está caída', async () => {
    const { app } = createTestApp({ checkDatabase: () => Promise.resolve(false) });
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ status: 'degraded', database: 'down' });
  });
});

describe('seguridad base', () => {
  it('envía cabeceras de Helmet y oculta X-Powered-By', async () => {
    const res = await request(createTestApp().app).get('/api/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('permite CORS solo a orígenes de la lista blanca', async () => {
    const { app } = createTestApp();
    const allowed = await request(app).get('/api/health').set('Origin', TEST_ORIGIN);
    const blocked = await request(app)
      .get('/api/health')
      .set('Origin', 'https://sitio-malicioso.com');

    expect(allowed.headers['access-control-allow-origin']).toBe(TEST_ORIGIN);
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('devuelve 404 en JSON para rutas desconocidas', async () => {
    const res = await request(createTestApp().app).get('/api/no-existe');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Recurso no encontrado' } });
  });

  it('devuelve 400 sin detalles internos ante JSON mal formado', async () => {
    const res = await request(createTestApp().app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"roto":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: { code: 'BAD_REQUEST', message: 'Petición inválida' } });
  });
});
