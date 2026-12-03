import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  createMockProvider,
  MOCK_SIGNATURE_HEADER,
  type MockWebhookPayload,
  mockPaymentPayload,
} from '../src/modules/payments/mock-provider.js';
import {
  balanceOf,
  buyCoins,
  createPackage,
  expectLedgerConsistent,
  startPurchase,
} from './coins-helpers.js';
import {
  createAgent,
  createTestApp,
  generousLimits,
  prisma,
  TEST_WEBHOOK_SECRET,
  verifiedUser,
} from './helpers.js';

const WEBHOOK_URL = '/api/webhooks/payments/mock';

/** La "pasarela" de los tests: firma con el mismo secreto que la app. */
const gateway = createMockProvider({
  secret: TEST_WEBHOOK_SECRET,
  appUrl: 'http://localhost:5173',
  toleranceSeconds: 300,
});

type App = ReturnType<typeof createTestApp>['app'];

function sendWebhook(app: App, payload: MockWebhookPayload, signer = gateway) {
  const { rawBody, headers } = signer.buildWebhook(payload);
  return request(app)
    .post(WEBHOOK_URL)
    .set('Content-Type', 'application/json')
    .set(MOCK_SIGNATURE_HEADER, String(headers[MOCK_SIGNATURE_HEADER]))
    .send(rawBody.toString('utf8'));
}

async function setup() {
  const ctx = createTestApp();
  const user = await verifiedUser(ctx.app, ctx.mailer);
  return { ...ctx, user };
}

describe('paquetes de coins', () => {
  it('lista solo los paquetes activos (público)', async () => {
    const { app } = createTestApp();
    const active = await createPackage(500, 4999);
    const inactive = await createPackage(900);
    await prisma.coinPackage.update({ where: { id: inactive.id }, data: { isActive: false } });

    const res = await request(app).get('/api/coin-packages');
    expect(res.status).toBe(200);
    const ids = (res.body.items as { id: string }[]).map((p) => p.id);
    expect(ids).toContain(active.id);
    expect(ids).not.toContain(inactive.id);
    expect(res.body.items).toContainEqual({
      id: active.id,
      name: '500 coins',
      coins: 500,
      priceCents: 4999,
      currency: 'ARS',
    });
  });
});

describe('compra de coins', () => {
  it('iniciar una compra NO acredita nada: queda pendiente con link a la pasarela', async () => {
    const { user } = await setup();
    const pack = await createPackage(100, 1500);

    const { purchase, checkoutUrl } = (await startPurchase(user, pack.id)) as unknown as {
      purchase: { id: string; status: string; coins: number; priceCents: number };
      checkoutUrl: string;
    };
    expect(purchase).toMatchObject({ status: 'PENDING', coins: 100, priceCents: 1500 });
    expect(checkoutUrl).toBe(`http://localhost:5173/pagos/prueba/${purchase.id}`);
    expect(await balanceOf(user)).toBe(0);
  });

  it('un webhook firmado y aprobado acredita las coins una sola vez', async () => {
    const { app, user } = await setup();
    const pack = await createPackage(100, 1500);
    const { purchase } = await startPurchase(user, pack.id);
    const payload = mockPaymentPayload(purchase, 'approved');

    const first = await sendWebhook(app, payload);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ received: true, outcome: 'credited' });
    expect(await balanceOf(user)).toBe(100);

    // La pasarela reintenta el mismo webhook: no se acredita de nuevo.
    const retry = await sendWebhook(app, payload);
    expect(retry.body.outcome).toBe('already_credited');
    expect(await balanceOf(user)).toBe(100);

    const row = await prisma.coinPurchase.findUniqueOrThrow({ where: { id: purchase.id } });
    expect(row).toMatchObject({ status: 'PAID', providerPaymentId: payload.data.paymentId });
    expect(row.paidAt).not.toBeNull();
    await expectLedgerConsistent(user.email);
  });

  it('el mismo webhook llegando varias veces a la vez acredita una sola vez', async () => {
    const { app, user } = await setup();
    const pack = await createPackage(70);
    const { purchase } = await startPurchase(user, pack.id);
    const payload = mockPaymentPayload(purchase, 'approved');

    const results = await Promise.all(Array.from({ length: 6 }, () => sendWebhook(app, payload)));
    const outcomes = results.map((r) => r.body.outcome as string).sort();
    expect(outcomes).toEqual([
      'already_credited',
      'already_credited',
      'already_credited',
      'already_credited',
      'already_credited',
      'credited',
    ]);
    expect(await balanceOf(user)).toBe(70);
  });

  it('un segundo pago distinto para la misma compra no suma coins (queda para revisar)', async () => {
    const { app, user } = await setup();
    const pack = await createPackage(50);
    const { purchase } = await startPurchase(user, pack.id);
    await sendWebhook(app, mockPaymentPayload(purchase, 'approved'));

    const second = await sendWebhook(app, mockPaymentPayload(purchase, 'approved'));
    expect(second.body.outcome).toBe('duplicate_payment');
    expect(await balanceOf(user)).toBe(50);
  });

  it('un id de pago ya usado en otra compra no acredita la segunda', async () => {
    const { app, user } = await setup();
    const pack = await createPackage(40);
    const { purchase: a } = await startPurchase(user, pack.id);
    const { purchase: b } = await startPurchase(user, pack.id);
    const payA = mockPaymentPayload(a, 'approved');
    await sendWebhook(app, payA);

    const reused = await sendWebhook(app, {
      ...mockPaymentPayload(b, 'approved'),
      data: { ...payA.data, purchaseId: b.id },
    });
    expect(reused.body.outcome).toBe('payment_id_reused');
    expect(await balanceOf(user)).toBe(40);
    expect((await prisma.coinPurchase.findUniqueOrThrow({ where: { id: b.id } })).status).toBe(
      'PENDING',
    );
  });

  it('no acredita si el monto o la moneda no coinciden con la compra', async () => {
    const { app, user } = await setup();
    const pack = await createPackage(100, 1500);
    const { purchase } = await startPurchase(user, pack.id);

    const cheaper = await sendWebhook(
      app,
      mockPaymentPayload({ ...purchase, priceCents: 1 }, 'approved'),
    );
    expect(cheaper.body.outcome).toBe('amount_mismatch');
    const otherCurrency = await sendWebhook(
      app,
      mockPaymentPayload({ ...purchase, currency: 'USD' }, 'approved'),
    );
    expect(otherCurrency.body.outcome).toBe('amount_mismatch');
    expect(await balanceOf(user)).toBe(0);
  });

  it('rechaza webhooks sin firma, con firma falsa o vencidos, sin acreditar', async () => {
    const { app, user } = await setup();
    const pack = await createPackage(100);
    const { purchase } = await startPurchase(user, pack.id);
    const payload = mockPaymentPayload(purchase, 'approved');

    const unsigned = await request(app).post(WEBHOOK_URL).send(payload);
    expect(unsigned.status).toBe(400);
    expect(unsigned.body.error.code).toBe('INVALID_WEBHOOK');

    const attacker = createMockProvider({
      secret: 'secreto-que-adivino-el-atacante-1234567890',
      appUrl: '',
      toleranceSeconds: 300,
    });
    expect((await sendWebhook(app, payload, attacker)).status).toBe(400);

    const old = createMockProvider({
      secret: TEST_WEBHOOK_SECRET,
      appUrl: '',
      toleranceSeconds: 300,
      now: () => Math.floor(Date.now() / 1000) - 3600,
    });
    expect((await sendWebhook(app, payload, old)).status).toBe(400);

    expect(await balanceOf(user)).toBe(0);
  });

  it('un pago rechazado marca la compra como fallida; si después se aprueba, acredita', async () => {
    const { app, user } = await setup();
    const pack = await createPackage(30);
    const { purchase } = await startPurchase(user, pack.id);

    const rejected = await sendWebhook(app, mockPaymentPayload(purchase, 'rejected'));
    expect(rejected.body.outcome).toBe('marked_failed');
    expect(
      (await user.agent.get(`/api/wallet/purchases/${purchase.id}`)).body.purchase.status,
    ).toBe('FAILED');

    const approved = await sendWebhook(app, mockPaymentPayload(purchase, 'approved'));
    expect(approved.body.outcome).toBe('credited');
    expect(await balanceOf(user)).toBe(30);
  });

  it('webhooks de compras inexistentes se ignoran sin error', async () => {
    const { app } = await setup();
    const res = await sendWebhook(
      app,
      mockPaymentPayload({ id: randomUUID(), priceCents: 100, currency: 'ARS' }, 'approved'),
    );
    expect(res.status).toBe(200);
    expect(res.body.outcome).toBe('unknown_purchase');
  });

  it('el webhook no necesita sesión ni CSRF (se autentica por firma)', async () => {
    const { app, user } = await setup();
    const { purchase } = await startPurchase(user, (await createPackage(5)).id);
    // supertest sin cookies ni cabecera CSRF:
    expect((await sendWebhook(app, mockPaymentPayload(purchase, 'approved'))).status).toBe(200);
  });
});

describe('pasarela de prueba (simulación)', () => {
  it('aprobar el pago pasa por el webhook firmado y acredita', async () => {
    const { user } = await setup();
    await buyCoins(user, 250);
    expect(await balanceOf(user)).toBe(250);

    const history = await user.agent.get('/api/wallet/transactions');
    expect(history.status).toBe(200);
    expect(history.body.items).toHaveLength(1);
    expect(history.body.items[0]).toMatchObject({
      type: 'PURCHASE',
      amount: 250,
      balanceAfter: 250,
      image: null,
    });
  });

  it('no se puede simular dos veces ni simular la compra de otro usuario', async () => {
    const { app, mailer, user } = await setup();
    const { purchase } = await startPurchase(user, (await createPackage(10)).id);
    const simulate = (who: typeof user) =>
      who.agent
        .post(`/api/wallet/purchases/${purchase.id}/simulate`)
        .set('X-CSRF-Token', who.csrfToken)
        .send({ outcome: 'approved' });

    const intruder = await verifiedUser(app, mailer);
    expect((await simulate(intruder)).status).toBe(404);
    expect((await intruder.agent.get(`/api/wallet/purchases/${purchase.id}`)).status).toBe(404);

    expect((await simulate(user)).status).toBe(200);
    const again = await simulate(user);
    expect(again.status).toBe(409);
    expect(await balanceOf(user)).toBe(10);
  });

  it('valida la entrada', async () => {
    const { user } = await setup();
    const { purchase } = await startPurchase(user, (await createPackage(10)).id);
    const res = await user.agent
      .post(`/api/wallet/purchases/${purchase.id}/simulate`)
      .set('X-CSRF-Token', user.csrfToken)
      .send({ outcome: 'approved', coins: 1_000_000 });
    expect(res.status).toBe(400);
  });
});

describe('acceso a la billetera', () => {
  it('exige sesión; comprar exige email confirmado y un paquete activo', async () => {
    const { app, user } = await setup();
    const visitor = await createAgent(app);
    expect((await visitor.agent.get('/api/wallet')).status).toBe(401);
    expect((await visitor.agent.get('/api/wallet/transactions')).status).toBe(401);

    const pack = await createPackage(10);
    await prisma.coinPackage.update({ where: { id: pack.id }, data: { isActive: false } });
    const inactive = await user.agent
      .post('/api/wallet/purchases')
      .set('X-CSRF-Token', user.csrfToken)
      .send({ packageId: pack.id });
    expect(inactive.status).toBe(404);

    const bad = await user.agent
      .post('/api/wallet/purchases')
      .set('X-CSRF-Token', user.csrfToken)
      .send({ packageId: pack.id, coins: 999 });
    expect(bad.status).toBe(400);

    await prisma.user.update({ where: { email: user.email }, data: { emailVerifiedAt: null } });
    const unverified = await user.agent
      .post('/api/wallet/purchases')
      .set('X-CSRF-Token', user.csrfToken)
      .send({ packageId: (await createPackage(10)).id });
    expect(unverified.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('una wallet nueva tiene saldo 0 y el historial se pagina', async () => {
    const { user } = await setup();
    expect(await balanceOf(user)).toBe(0);
    for (const coins of [1, 2, 3]) await buyCoins(user, coins);

    const first = await user.agent.get('/api/wallet/transactions?limit=2');
    expect(first.body.items.map((t: { amount: number }) => t.amount)).toEqual([3, 2]);
    expect(first.body.nextCursor).toBeTypeOf('string');
    const second = await user.agent.get(
      `/api/wallet/transactions?limit=2&cursor=${String(first.body.nextCursor)}`,
    );
    expect(second.body.items.map((t: { amount: number }) => t.amount)).toEqual([1]);
    expect(second.body.nextCursor).toBeNull();
  });

  it('las compras tienen rate limit por usuario', async () => {
    const { app, mailer } = createTestApp({
      config: { rateLimits: generousLimits({ purchasePerUser: { windowMs: 60_000, limit: 1 } }) },
    });
    const user = await verifiedUser(app, mailer);
    const pack = await createPackage(10);
    const buy = () =>
      user.agent
        .post('/api/wallet/purchases')
        .set('X-CSRF-Token', user.csrfToken)
        .send({ packageId: pack.id });
    expect((await buy()).status).toBe(201);
    expect((await buy()).status).toBe(429);
  });
});
