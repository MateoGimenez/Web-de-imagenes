import { describe, expect, it } from 'vitest';
import type { ErrorContext, ErrorReporter } from '../src/lib/error-reporter.js';
import type { StackTranslator } from '../src/lib/source-maps.js';
import { createAgent, createTestApp, generousLimits } from './helpers.js';

/** Reporter falso: guarda lo que se habría mandado a Sentry. */
function memoryReporter() {
  const captured: { error: unknown; context: ErrorContext | undefined }[] = [];
  const reporter: ErrorReporter = {
    capture: (error, context) => {
      captured.push({ error, context });
    },
    flush: () => Promise.resolve(),
  };
  return { reporter, captured };
}

const report = {
  kind: 'error',
  message: "Cannot read properties of undefined (reading 'id')",
  stack: 'TypeError: x\n    at Visor (https://fotos.ejemplo.com/assets/index-abc.js:1:200)',
  path: '/c/club-atletico',
};

describe('POST /api/client-errors', () => {
  it('registra el error del navegador y lo manda al seguimiento de errores', async () => {
    const { reporter, captured } = memoryReporter();
    const { app } = createTestApp({ errorReporter: reporter });
    const { agent, csrfToken } = await createAgent(app);

    const res = await agent.post('/api/client-errors').set('X-CSRF-Token', csrfToken).send(report);

    expect(res.status).toBe(204);
    expect(captured).toHaveLength(1);
    const [{ error, context }] = captured as [(typeof captured)[number]];
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).name).toBe('ErrorDelNavegador');
    expect((error as Error).message).toBe(report.message);
    expect((error as Error).stack).toBe(report.stack);
    expect(context?.tags).toEqual({ origen: 'web', tipo: 'error' });
    expect(context?.extra?.ruta).toBe('/c/club-atletico');
  });

  it('manda el stack traducido al código original (source maps privados)', async () => {
    const { reporter, captured } = memoryReporter();
    const stackTranslator: StackTranslator = {
      translate: (stack) =>
        Promise.resolve(stack.replace(/https:\S+index-abc\.js:1:200/, 'src/pages/Visor.tsx:42:7')),
    };
    const { app } = createTestApp({ errorReporter: reporter, stackTranslator });
    const { agent, csrfToken } = await createAgent(app);

    const res = await agent.post('/api/client-errors').set('X-CSRF-Token', csrfToken).send(report);

    expect(res.status).toBe(204);
    expect((captured[0]?.error as Error).stack).toBe(
      'TypeError: x\n    at Visor (src/pages/Visor.tsx:42:7)',
    );
  });

  it('exige el token CSRF (un sitio ajeno no puede llenar el panel)', async () => {
    const { reporter, captured } = memoryReporter();
    const { app } = createTestApp({ errorReporter: reporter });
    const { agent } = await createAgent(app);

    const res = await agent.post('/api/client-errors').send(report);

    expect(res.status).toBe(403);
    expect(captured).toHaveLength(0);
  });

  it('rechaza reportes inválidos (por ejemplo, una ruta con query)', async () => {
    const { reporter, captured } = memoryReporter();
    const { app } = createTestApp({ errorReporter: reporter });
    const { agent, csrfToken } = await createAgent(app);

    const res = await agent
      .post('/api/client-errors')
      .set('X-CSRF-Token', csrfToken)
      .send({ ...report, path: '/restablecer-clave?token=secreto' });

    expect(res.status).toBe(400);
    expect(captured).toHaveLength(0);
  });

  it('tiene rate limit por IP', async () => {
    const { app } = createTestApp({
      config: {
        rateLimits: generousLimits({ clientErrorsPerIp: { windowMs: 60_000, limit: 2 } }),
      },
    });
    const { agent, csrfToken } = await createAgent(app);
    const send = () => agent.post('/api/client-errors').set('X-CSRF-Token', csrfToken).send(report);

    expect((await send()).status).toBe(204);
    expect((await send()).status).toBe(204);
    expect((await send()).status).toBe(429);
  });
});

describe('errores inesperados de la API', () => {
  it('se reportan sin la query de la URL y responden 500 sin detalles', async () => {
    const { reporter, captured } = memoryReporter();
    const { app } = createTestApp({
      errorReporter: reporter,
      checkDatabase: () => Promise.reject(new Error('se cortó la conexión')),
    });
    const { agent } = await createAgent(app);

    const res = await agent.get('/api/health?token=secreto');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Error interno' } });
    expect(captured).toHaveLength(1);
    expect((captured[0]?.error as Error).message).toBe('se cortó la conexión');
    expect(captured[0]?.context?.extra).toEqual({ ruta: '/api/health' });
    expect(captured[0]?.context?.tags).toEqual({ origen: 'api', metodo: 'GET' });
  });

  it('los errores esperados (404, validación) no se reportan', async () => {
    const { reporter, captured } = memoryReporter();
    const { app } = createTestApp({ errorReporter: reporter });
    const { agent, csrfToken } = await createAgent(app);

    await agent.get('/api/no-existe');
    await agent.post('/api/auth/login').set('X-CSRF-Token', csrfToken).send({ email: 'x' });

    expect(captured).toHaveLength(0);
  });
});
