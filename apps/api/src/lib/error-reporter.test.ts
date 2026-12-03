import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ErrorEvent } from '@sentry/node';
import { pino } from 'pino';
import { afterAll, describe, expect, it } from 'vitest';
import {
  createErrorReporter,
  noopErrorReporter,
  scrubEvent,
  stripQuery,
} from './error-reporter.js';

const logger = pino({ level: 'silent' });

describe('stripQuery', () => {
  it('saca la query y el hash', () => {
    expect(stripQuery('/api/auth/reset?token=abc#x')).toBe('/api/auth/reset');
    expect(stripQuery('/api/images/1')).toBe('/api/images/1');
  });
});

describe('scrubEvent', () => {
  it('borra cookies, cabeceras, cuerpo y query; del usuario deja solo el id', () => {
    const event = {
      type: undefined,
      request: {
        method: 'POST',
        url: 'https://fotos.ejemplo.com/api/auth/reset-password?token=secreto',
        headers: { cookie: 'sid=abc', authorization: 'Bearer x' },
        cookies: { sid: 'abc' },
        data: { password: 'clave' },
        query_string: 'token=secreto',
      },
      user: { id: 'u1', email: 'persona@ejemplo.com', ip_address: '1.2.3.4' },
      breadcrumbs: [{ message: 'algo' }],
    } as ErrorEvent;

    const scrubbed = scrubEvent(event);

    expect(scrubbed.request).toEqual({
      method: 'POST',
      url: 'https://fotos.ejemplo.com/api/auth/reset-password',
    });
    expect(scrubbed.user).toEqual({ id: 'u1' });
    expect(scrubbed.breadcrumbs).toBeUndefined();
  });
});

describe('createErrorReporter', () => {
  it('sin DSN no reporta nada', async () => {
    expect(await createErrorReporter({ environment: 'test' }, logger)).toBe(noopErrorReporter);
  });

  // Un "Sentry" falso en localhost: comprueba qué sale realmente por la red.
  const received: string[] = [];
  const server: Server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString()));
    req.on('end', () => {
      received.push(body);
      res.writeHead(200).end('{}');
    });
  });
  afterAll(() => {
    server.close();
  });

  it('con DSN manda el error con sus etiquetas y sin datos personales', async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const reporter = await createErrorReporter(
      { dsn: `http://clave@127.0.0.1:${String(port)}/1`, environment: 'test', release: 'abc123' },
      logger,
    );

    reporter.capture(new Error('falló algo'), {
      tags: { origen: 'api' },
      extra: { ruta: '/api/wallet' },
      userId: 'usuario-1',
    });
    await reporter.flush(5000);

    const envelope = received.join('\n');
    expect(envelope).toContain('falló algo');
    expect(envelope).toContain('"origen":"api"');
    expect(envelope).toContain('"release":"abc123"');
    expect(envelope).toContain('"id":"usuario-1"');
    expect(envelope).not.toContain('ip_address');
  });
});
