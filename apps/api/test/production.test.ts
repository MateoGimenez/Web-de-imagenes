import { randomUUID } from 'node:crypto';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { signingWindow } from '../src/lib/storage/object-storage.js';
import { PostgresRateLimitStore } from '../src/middlewares/rate-limit-store.js';
import { createMaintenanceService } from '../src/modules/maintenance/maintenance.service.js';
import {
  createMockProvider,
  MOCK_SIGNATURE_HEADER,
  mockPaymentPayload,
} from '../src/modules/payments/mock-provider.js';
import { startOrder, uploadImage } from './orders-helpers.js';
import {
  createAgent,
  createTestApp,
  generousLimits,
  prisma,
  TEST_WEBHOOK_SECRET,
  uniqueEmail,
  verifiedCreator,
  verifiedUser,
} from './helpers.js';

const HOUR = 60 * 60 * 1000;

describe('rate limit compartido en Postgres', () => {
  function store(prefix: string, windowMs = 60_000) {
    const instance = new PostgresRateLimitStore(prisma, prefix);
    instance.init({ windowMs } as Parameters<PostgresRateLimitStore['init']>[0]);
    return instance;
  }

  it('dos instancias de la API comparten el mismo contador', async () => {
    const prefix = `test-${randomUUID()}:`;
    const a = store(prefix);
    const b = store(prefix);
    expect((await a.increment('ip:1')).totalHits).toBe(1);
    expect((await b.increment('ip:1')).totalHits).toBe(2);
    expect((await a.increment('ip:1')).totalHits).toBe(3);
    expect((await b.get('ip:1'))?.totalHits).toBe(3);
  });

  it('pedidos simultáneos no se pisan: cada uno recibe un número distinto', async () => {
    const s = store(`test-${randomUUID()}:`);
    const hits = await Promise.all(Array.from({ length: 25 }, () => s.increment('user:x')));
    expect(hits.map((h) => h.totalHits).sort((x, y) => x - y)).toEqual(
      Array.from({ length: 25 }, (_, i) => i + 1),
    );
  });

  it('cuando vence la ventana, el contador vuelve a empezar', async () => {
    const s = store(`test-${randomUUID()}:`, 1000);
    await s.increment('k');
    await s.increment('k');
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(await s.get('k')).toBeUndefined();
    expect((await s.increment('k')).totalHits).toBe(1);
  });

  it('decrement y resetKey', async () => {
    const s = store(`test-${randomUUID()}:`);
    await s.increment('k');
    await s.increment('k');
    await s.decrement('k');
    expect((await s.get('k'))?.totalHits).toBe(1);
    await s.resetKey('k');
    expect(await s.get('k')).toBeUndefined();
  });

  it('el límite vale para todas las instancias: la segunda API también bloquea', async () => {
    const prefix = `shared-${randomUUID()}`;
    const limits = generousLimits({ registerPerIp: { windowMs: 60_000, limit: 2 } });
    const shared = (p: string) => new PostgresRateLimitStore(prisma, `${prefix}:${p}`);
    const one = createTestApp({ config: { rateLimits: limits }, rateLimitStore: shared });
    const two = createTestApp({ config: { rateLimits: limits }, rateLimitStore: shared });

    const register = async (app: typeof one.app) => {
      const { agent, csrfToken } = await createAgent(app);
      return agent
        .post('/api/auth/register')
        .set('X-CSRF-Token', csrfToken)
        .send({ email: uniqueEmail(), password: 'clave-segura-123' });
    };
    expect((await register(one.app)).status).toBe(201);
    expect((await register(two.app)).status).toBe(201);
    expect((await register(one.app)).status).toBe(429);
    expect((await register(two.app)).status).toBe(429);
  });
});

describe('limpieza periódica', () => {
  const maintenance = createMaintenanceService({
    prisma,
    logger: pino({ level: 'silent' }),
    config: { intervalMinutes: 0, pendingOrderTtlMs: 24 * HOUR },
  });

  it('borra sesiones, tokens y contadores vencidos, y nada vigente', async () => {
    const { app, mailer } = createTestApp();
    const user = await verifiedUser(app, mailer);
    const dbUser = await prisma.user.findUniqueOrThrow({ where: { email: user.email } });
    const past = new Date(Date.now() - HOUR);
    const expired = await prisma.session.create({
      data: { userId: dbUser.id, tokenHash: randomUUID(), expiresAt: past },
    });
    await prisma.rateLimitHit.create({
      data: { key: `old-${randomUUID()}`, hits: 3, resetAt: past },
    });

    const result = await maintenance.runOnce();
    expect(result.expiredSessions).toBeGreaterThanOrEqual(1);
    expect(result.expiredRateLimits).toBeGreaterThanOrEqual(1);
    expect(await prisma.session.findUnique({ where: { id: expired.id } })).toBeNull();
    // La sesión vigente sigue funcionando.
    expect((await user.agent.get('/api/auth/me')).body.user.email).toBe(user.email);
  });

  it('un pedido PENDING abandonado pasa a FAILED sin entregar fotos; si después llega el pago, se paga', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const user = await verifiedUser(app, mailer);
    const { order } = await startOrder(user, [await uploadImage(creator, 70000)]);
    const fresh = await startOrder(user, [await uploadImage(creator, 70000)]);
    await prisma.order.update({
      where: { id: order.id },
      data: { createdAt: new Date(Date.now() - 25 * HOUR) },
    });

    const result = await maintenance.runOnce();
    expect(result.abandonedOrders).toBeGreaterThanOrEqual(1);
    const old = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(old.status).toBe('FAILED');
    const recent = await prisma.order.findUniqueOrThrow({ where: { id: fresh.order.id } });
    expect(recent.status).toBe('PENDING');
    const owned = () => prisma.unlock.count({ where: { user: { email: user.email } } });
    expect(await owned()).toBe(0);

    // El aviso de pago aprobado llega tarde: se paga igual (una sola vez).
    const gateway = createMockProvider({
      secret: TEST_WEBHOOK_SECRET,
      appUrl: 'http://localhost:5173',
      toleranceSeconds: 300,
    });
    const { rawBody, headers } = gateway.buildWebhook(mockPaymentPayload(order, 'approved'));
    const res = await request(app)
      .post('/api/webhooks/payments/mock')
      .set('Content-Type', 'application/json')
      .set(MOCK_SIGNATURE_HEADER, String(headers[MOCK_SIGNATURE_HEADER]))
      .send(rawBody.toString('utf8'));
    expect(res.body.outcome).toBe('paid');
    expect(await owned()).toBe(1);
  });
});

describe('URLs firmadas de vistas previas', () => {
  it('dentro de una ventana se firma igual y siempre quedan al menos ttl segundos', () => {
    const ttl = 300;
    const base = Date.UTC(2026, 0, 1, 12, 0, 0); // múltiplo de 300 s
    const first = signingWindow(ttl, true, base + 1_000);
    const later = signingWindow(ttl, true, base + 299_000);
    expect(later).toEqual(first);
    for (const offset of [0, 1_000, 150_000, 299_999]) {
      const now = base + offset;
      const { expiresAt } = signingWindow(ttl, true, now);
      expect(expiresAt - Math.floor(now / 1000)).toBeGreaterThan(ttl);
      expect(expiresAt - Math.floor(now / 1000)).toBeLessThanOrEqual(2 * ttl);
    }
    expect(signingWindow(ttl, true, base + 300_000)).not.toEqual(first);
  });

  it('sin reusable (originales) vence exactamente a los ttl segundos', () => {
    const now = Date.UTC(2026, 0, 1, 12, 3, 7);
    expect(signingWindow(120, false, now)).toEqual({
      signedAt: now / 1000,
      expiresAt: now / 1000 + 120,
    });
  });

  it('dos pedidos seguidos de la galería reciben la misma URL de vista previa, pero el original no', async () => {
    const { app, mailer } = createTestApp();
    const creator = await verifiedCreator(app, mailer);
    const imageId = await uploadImage(creator);
    const a = await request(app).get(`/api/images/${imageId}`);
    const b = await request(app).get(`/api/images/${imageId}`);
    expect(a.body.image.previewUrl).toBe(b.body.image.previewUrl);

    const firstOriginal = await creator.agent.get(`/api/images/${imageId}/original`);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const secondOriginal = await creator.agent.get(`/api/images/${imageId}/original`);
    expect(firstOriginal.body.url).not.toBe(secondOriginal.body.url);
  });
});
