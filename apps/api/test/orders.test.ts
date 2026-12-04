import { randomUUID } from 'node:crypto';
import type { Order } from '@app/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  createMockProvider,
  MOCK_SIGNATURE_HEADER,
  type MockWebhookPayload,
  mockPaymentPayload,
} from '../src/modules/payments/mock-provider.js';
import {
  buyPhotos,
  createAlbum,
  postOrder,
  simulate,
  startOrder,
  uploadImage,
} from './orders-helpers.js';
import {
  createAgent,
  createTestApp,
  generousLimits,
  prisma,
  TEST_WEBHOOK_SECRET,
  verifiedCreator,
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
type LoggedIn = Awaited<ReturnType<typeof verifiedUser>>;

function sendWebhook(app: App, payload: MockWebhookPayload, signer = gateway) {
  const { rawBody, headers } = signer.buildWebhook(payload);
  return request(app)
    .post(WEBHOOK_URL)
    .set('Content-Type', 'application/json')
    .set(MOCK_SIGNATURE_HEADER, String(headers[MOCK_SIGNATURE_HEADER]))
    .send(rawBody.toString('utf8'));
}

function refundWebhook(app: App, paymentId: string, type: 'payment.refunded' = 'payment.refunded') {
  return sendWebhook(app, { id: `evt_${randomUUID()}`, type, data: { paymentId } });
}

async function setup() {
  const ctx = createTestApp();
  const creator = await verifiedCreator(ctx.app, ctx.mailer);
  const user = await verifiedUser(ctx.app, ctx.mailer);
  return { ...ctx, creator, user };
}

const isOwned = async (user: LoggedIn, imageId: string) =>
  (await user.agent.get(`/api/images/${imageId}`)).body.image.access === 'unlocked';

const ownedCount = (email: string) => prisma.unlock.count({ where: { user: { email } } });

/**
 * Guarda descuentos por cantidad como lo haría el dueño desde el panel (un admin). Son de todo
 * el sitio: solo este archivo los cambia y cada test los vuelve a dejar vacíos.
 */
async function setTiers(
  { app, mailer }: Pick<Awaited<ReturnType<typeof setup>>, 'app' | 'mailer'>,
  discountTiers: { minPhotos: number; percent: number }[],
) {
  const owner = await verifiedUser(app, mailer);
  await prisma.user.update({ where: { email: owner.email }, data: { role: 'ADMIN' } });
  const res = await owner.agent
    .put('/api/creator/site/settings')
    .set('X-CSRF-Token', owner.csrfToken)
    .send({ discountTiers });
  expect(res.status).toBe(200);
}

describe('crear un pedido', () => {
  it('cobra el precio propio o el del evento, sin entregar nada hasta el pago', async () => {
    const { creator, user } = await setup();
    const album = await createAlbum(creator, 150000);
    const fromEvent = await uploadImage(creator, undefined, { albumId: album, paid: true });
    const own = await uploadImage(creator, 99950, { albumId: album });

    const { order, checkoutUrl, skipped } = await startOrder(user, [fromEvent, own]);
    expect(order).toMatchObject({
      status: 'PENDING',
      subtotalCents: 249950,
      discountPercent: 0,
      discountCents: 0,
      totalCents: 249950,
      currency: 'ARS',
      paidAt: null,
    });
    expect(order.items.map((item) => [item.imageId, item.priceCents])).toEqual([
      [fromEvent, 150000],
      [own, 99950],
    ]);
    expect(order.items[0]?.thumbUrl).toBeTypeOf('string');
    expect(order.items[0]?.albumSlug).toBeTypeOf('string');
    expect(skipped).toEqual([]);
    expect(checkoutUrl).toBe(`http://localhost:5173/pagos/prueba/${order.id}`);
    expect(await ownedCount(user.email)).toBe(0);
  });

  it('aplica el descuento vigente por cantidad (redondeado a pesos enteros)', async () => {
    const ctx = await setup();
    const { creator, user } = ctx;
    await setTiers(ctx, [
      { minPhotos: 2, percent: 10 },
      { minPhotos: 3, percent: 15 },
    ]);
    const ids = [
      await uploadImage(creator, 100050),
      await uploadImage(creator, 100050),
      await uploadImage(creator, 100050),
    ];
    const { order } = await startOrder(user, ids);
    // 15 % de 3001,50 = 450,225 → se descuentan 450 pesos justos.
    expect(order).toMatchObject({
      subtotalCents: 300150,
      discountPercent: 15,
      discountCents: 45000,
      totalCents: 255150,
    });
    await setTiers(ctx, []);
  });

  it('saltea las propias, gratis, ya compradas, sin precio y retiradas', async () => {
    const { creator, user } = await setup();
    const paid = await uploadImage(creator, 50000);
    const free = await uploadImage(creator);
    const bought = await uploadImage(creator, 50000);
    const removed = await uploadImage(creator, 50000);
    const unpriced = await uploadImage(creator, 50000);
    await buyPhotos(user, [bought]);
    await prisma.image.update({ where: { id: removed }, data: { status: 'REMOVED' } });
    // Sin precio propio ni evento (solo puede pasar con datos viejos): no se vende.
    await prisma.image.update({ where: { id: unpriced }, data: { priceCents: null } });
    const missing = randomUUID();

    const { order, skipped } = await startOrder(user, [
      paid,
      free,
      bought,
      removed,
      unpriced,
      missing,
      paid,
    ]);
    expect(order.items.map((item) => item.imageId)).toEqual([paid]);
    expect(skipped).toEqual([free, bought, removed, unpriced, missing]);

    // El fotógrafo no paga sus propias fotos.
    const own = await postOrder(creator, [paid]);
    expect(own.status).toBe(409);
    expect(own.body.error.code).toBe('NOTHING_TO_PAY');
  });

  it('nunca confía en precios de la web y valida la entrada', async () => {
    const { creator, user } = await setup();
    const id = await uploadImage(creator, 50000);
    const withPrice = await user.agent
      .post('/api/orders')
      .set('X-CSRF-Token', user.csrfToken)
      .send({ imageIds: [id], totalCents: 1 });
    expect(withPrice.status).toBe(400);
    expect((await postOrder(user, [])).status).toBe(400);
    expect((await postOrder(user, ['no-es-uuid'])).status).toBe(400);
    expect(
      (
        await postOrder(
          user,
          Array.from({ length: 51 }, () => randomUUID()),
        )
      ).status,
    ).toBe(400);
  });

  it('exige sesión, email confirmado y CSRF; tiene rate limit por usuario', async () => {
    const { app, mailer } = createTestApp({
      config: { rateLimits: generousLimits({ orderPerUser: { windowMs: 60_000, limit: 1 } }) },
    });
    const creator = await verifiedCreator(app, mailer);
    const user = await verifiedUser(app, mailer);
    const id = await uploadImage(creator, 50000);

    const visitor = await createAgent(app);
    const anonymous = await visitor.agent
      .post('/api/orders')
      .set('X-CSRF-Token', visitor.csrfToken)
      .send({ imageIds: [id] });
    expect(anonymous.status).toBe(401);
    expect((await user.agent.post('/api/orders').send({ imageIds: [id] })).status).toBe(403);

    expect((await postOrder(user, [id])).status).toBe(201);
    expect((await postOrder(user, [id])).status).toBe(429);

    await prisma.user.update({ where: { email: user.email }, data: { emailVerifiedAt: null } });
    const other = await verifiedUser(app, mailer);
    await prisma.user.update({ where: { email: other.email }, data: { emailVerifiedAt: null } });
    expect((await postOrder(other, [id])).body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });
});

describe('pago del pedido (webhook)', () => {
  it('un webhook firmado y aprobado entrega las fotos una sola vez', async () => {
    const { app, creator, user } = await setup();
    const ids = [await uploadImage(creator, 50000), await uploadImage(creator, 70000)];
    const { order } = await startOrder(user, ids);
    const payload = mockPaymentPayload(order, 'approved');

    const first = await sendWebhook(app, payload);
    expect(first.body).toEqual({ received: true, outcome: 'paid' });
    expect(await isOwned(user, ids[0] ?? '')).toBe(true);

    const retry = await sendWebhook(app, payload);
    expect(retry.body.outcome).toBe('already_paid');
    expect(await ownedCount(user.email)).toBe(2);

    const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(row).toMatchObject({ status: 'PAID', providerPaymentId: payload.data.paymentId });
    expect(row.paidAt).not.toBeNull();

    // El original ya se puede descargar.
    expect((await user.agent.get(`/api/images/${ids[0] ?? ''}/original`)).status).toBe(200);
  });

  it('el mismo webhook llegando varias veces a la vez paga una sola vez', async () => {
    const { app, creator, user } = await setup();
    const { order } = await startOrder(user, [await uploadImage(creator, 50000)]);
    const payload = mockPaymentPayload(order, 'approved');
    const results = await Promise.all(Array.from({ length: 6 }, () => sendWebhook(app, payload)));
    const outcomes = results.map((r) => r.body.outcome as string).sort();
    expect(outcomes).toEqual([...Array<string>(5).fill('already_paid'), 'paid']);
    expect(await ownedCount(user.email)).toBe(1);
  });

  it('reparte el descuento entre las fotos: "Mis fotos" muestra lo pagado por cada una', async () => {
    const ctx = await setup();
    const { creator, user } = ctx;
    await setTiers(ctx, [{ minPhotos: 2, percent: 10 }]);
    const ids = [await uploadImage(creator, 100000), await uploadImage(creator, 100000)];
    const order = await buyPhotos(user, ids);
    await setTiers(ctx, []);
    expect(order.totalCents).toBe(180000);

    const mine = await user.agent.get('/api/unlocks');
    expect(mine.status).toBe(200);
    expect(mine.body.items).toHaveLength(2);
    expect(mine.body.items[0]).toMatchObject({
      paidCents: 90000,
      currency: 'ARS',
      orderId: order.id,
      album: null,
    });
  });

  it('dos pedidos con la misma foto: el segundo pago no la duplica (queda para revisar)', async () => {
    const { app, creator, user } = await setup();
    const id = await uploadImage(creator, 50000);
    const { order: a } = await startOrder(user, [id]);
    const { order: b } = await startOrder(user, [id]);
    expect((await sendWebhook(app, mockPaymentPayload(a, 'approved'))).body.outcome).toBe('paid');
    expect((await sendWebhook(app, mockPaymentPayload(b, 'approved'))).body.outcome).toBe(
      'paid_with_gaps',
    );
    expect(await ownedCount(user.email)).toBe(1);
  });

  it('un segundo pago distinto para el mismo pedido no entrega nada más', async () => {
    const { app, creator, user } = await setup();
    const { order } = await startOrder(user, [await uploadImage(creator, 50000)]);
    await sendWebhook(app, mockPaymentPayload(order, 'approved'));
    const second = await sendWebhook(app, mockPaymentPayload(order, 'approved'));
    expect(second.body.outcome).toBe('duplicate_payment');
  });

  it('un id de pago ya usado en otro pedido no paga el segundo', async () => {
    const { app, creator, user } = await setup();
    const { order: a } = await startOrder(user, [await uploadImage(creator, 50000)]);
    const { order: b } = await startOrder(user, [await uploadImage(creator, 50000)]);
    const payA = mockPaymentPayload(a, 'approved');
    await sendWebhook(app, payA);
    const reused = await sendWebhook(app, {
      ...mockPaymentPayload(b, 'approved'),
      data: { ...payA.data, orderId: b.id },
    });
    expect(reused.body.outcome).toBe('payment_id_reused');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('PENDING');
    expect(await ownedCount(user.email)).toBe(1);
  });

  it('no paga si el monto o la moneda no coinciden con el pedido', async () => {
    const { app, creator, user } = await setup();
    const { order } = await startOrder(user, [await uploadImage(creator, 50000)]);
    const cheaper = await sendWebhook(
      app,
      mockPaymentPayload({ ...order, totalCents: 1 }, 'approved'),
    );
    expect(cheaper.body.outcome).toBe('amount_mismatch');
    const usd = await sendWebhook(
      app,
      mockPaymentPayload({ ...order, currency: 'USD' }, 'approved'),
    );
    expect(usd.body.outcome).toBe('amount_mismatch');
    expect(await ownedCount(user.email)).toBe(0);
  });

  it('rechaza webhooks sin firma, con firma falsa o vencidos, sin entregar nada', async () => {
    const { app, creator, user } = await setup();
    const { order } = await startOrder(user, [await uploadImage(creator, 50000)]);
    const payload = mockPaymentPayload(order, 'approved');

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
    expect(await ownedCount(user.email)).toBe(0);
  });

  it('un pago rechazado marca el pedido como fallido; si después se aprueba, paga', async () => {
    const { app, creator, user } = await setup();
    const { order } = await startOrder(user, [await uploadImage(creator, 50000)]);
    const rejected = await sendWebhook(app, mockPaymentPayload(order, 'rejected'));
    expect(rejected.body.outcome).toBe('marked_failed');
    expect((await user.agent.get(`/api/orders/${order.id}`)).body.order.status).toBe('FAILED');

    const approved = await sendWebhook(app, mockPaymentPayload(order, 'approved'));
    expect(approved.body.outcome).toBe('paid');
    expect(await ownedCount(user.email)).toBe(1);
  });

  it('webhooks de pedidos inexistentes se ignoran sin error', async () => {
    const { app } = await setup();
    const res = await sendWebhook(
      app,
      mockPaymentPayload({ id: randomUUID(), totalCents: 100, currency: 'ARS' }, 'approved'),
    );
    expect(res.status).toBe(200);
    expect(res.body.outcome).toBe('unknown_order');
  });
});

describe('devoluciones', () => {
  it('una devolución total o un contracargo quitan las fotos del pedido una sola vez', async () => {
    const { app, creator, user } = await setup();
    const keep = await uploadImage(creator, 50000);
    await buyPhotos(user, [keep]);
    const ids = [await uploadImage(creator, 50000), await uploadImage(creator, 50000)];
    const order = await buyPhotos(user, ids);
    const { providerPaymentId } = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    });

    const reversed = await refundWebhook(app, providerPaymentId ?? '');
    expect(reversed.body.outcome).toBe('reversed');
    expect((await refundWebhook(app, providerPaymentId ?? '')).body.outcome).toBe(
      'already_reversed',
    );
    expect(await isOwned(user, ids[0] ?? '')).toBe(false);
    expect(await isOwned(user, keep)).toBe(true); // las de otros pedidos no se tocan
    expect((await user.agent.get(`/api/images/${ids[0] ?? ''}/original`)).status).toBe(403);

    const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(row).toMatchObject({ status: 'REFUNDED', refundedCents: order.totalCents });
    expect(row.refundedAt).not.toBeNull();
    // Ya devuelto: un aviso de aprobación viejo no vuelve a entregar.
    expect(
      (
        await sendWebhook(app, {
          ...mockPaymentPayload(order, 'approved'),
          data: {
            ...mockPaymentPayload(order, 'approved').data,
            paymentId: providerPaymentId ?? '',
          },
        })
      ).body.outcome,
    ).toBe('already_reversed');
  });

  it('una devolución parcial se anota sin quitar fotos y no se suma dos veces', async () => {
    const { app, creator, user } = await setup();
    const order = await buyPhotos(user, [await uploadImage(creator, 50000)]);
    const { providerPaymentId } = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    });
    const partial = (refundedCents: number) =>
      sendWebhook(app, {
        id: `evt_${randomUUID()}`,
        type: 'payment.partially_refunded',
        data: { paymentId: providerPaymentId ?? '', refundedCents },
      });
    expect((await partial(10000)).body.outcome).toBe('partial_refund_recorded');
    expect((await partial(10000)).body.outcome).toBe('already_recorded');
    expect((await partial(5000)).body.outcome).toBe('already_recorded');
    expect(await ownedCount(user.email)).toBe(1);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).refundedCents).toBe(
      10000,
    );
  });

  it('una foto comprada no se puede borrar; devuelta, sí', async () => {
    const { app, creator, user } = await setup();
    const id = await uploadImage(creator, 50000);
    const order = await buyPhotos(user, [id]);
    const remove = () =>
      creator.agent.delete(`/api/creator/images/${id}`).set('X-CSRF-Token', creator.csrfToken);
    expect((await remove()).body.error.code).toBe('IMAGE_HAS_BUYERS');

    const { providerPaymentId } = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
    });
    await refundWebhook(app, providerPaymentId ?? '');
    expect((await remove()).status).toBe(204);
    // El comprobante queda, sin miniatura.
    const receipt = await user.agent.get(`/api/orders/${order.id}`);
    expect(receipt.body.order.items[0]).toMatchObject({ imageId: id, thumbUrl: null });
  });
});

describe('historial y pasarela de prueba', () => {
  it('lista mis pedidos (más nuevo primero, paginado) y solo el dueño ve cada uno', async () => {
    const { app, mailer, creator, user } = await setup();
    const ids = [
      await uploadImage(creator, 10000),
      await uploadImage(creator, 20000),
      await uploadImage(creator, 30000),
    ];
    const orders: Order[] = [];
    for (const id of ids) orders.push((await startOrder(user, [id])).order);

    const first = await user.agent.get('/api/orders?limit=2');
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toContain('no-store');
    expect(first.body.items.map((o: Order) => o.totalCents)).toEqual([30000, 20000]);
    const second = await user.agent.get(
      `/api/orders?limit=2&cursor=${String(first.body.nextCursor)}`,
    );
    expect(second.body.items.map((o: Order) => o.totalCents)).toEqual([10000]);
    expect(second.body.nextCursor).toBeNull();

    const intruder = await verifiedUser(app, mailer);
    expect((await intruder.agent.get(`/api/orders/${orders[0]?.id ?? ''}`)).status).toBe(404);
    expect((await intruder.agent.get('/api/orders')).body.items).toEqual([]);
    expect((await user.agent.get('/api/orders/no-es-uuid')).status).toBe(404);
    expect((await (await createAgent(app)).agent.get('/api/orders')).status).toBe(401);
  });

  it('la miniatura del pedido es la limpia recién cuando la foto es tuya', async () => {
    const { creator, user } = await setup();
    const id = await uploadImage(creator, 50000);
    const { order } = await startOrder(user, [id]);
    const before = order.items[0]?.thumbUrl ?? '';
    const paid = await simulate(user, order.id, 'approved');
    const after = (paid.body as { order: Order }).order.items[0]?.thumbUrl ?? '';
    expect(before).toContain('thumbs/');
    expect(after).toContain('cleanthumbs/');
  });

  it('no se puede simular dos veces ni simular el pedido de otro usuario', async () => {
    const { app, mailer, creator, user } = await setup();
    const { order } = await startOrder(user, [await uploadImage(creator, 50000)]);
    const intruder = await verifiedUser(app, mailer);
    expect((await simulate(intruder, order.id, 'approved')).status).toBe(404);
    expect((await simulate(user, order.id, 'approved')).status).toBe(200);
    const again = await simulate(user, order.id, 'approved');
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ORDER_NOT_PENDING');

    const bad = await user.agent
      .post(`/api/orders/${order.id}/simulate`)
      .set('X-CSRF-Token', user.csrfToken)
      .send({ outcome: 'approved', totalCents: 1 });
    expect(bad.status).toBe(400);
  });

  it('el pago rechazado en la pasarela de prueba deja el pedido FAILED', async () => {
    const { creator, user } = await setup();
    const { order } = await startOrder(user, [await uploadImage(creator, 50000)]);
    const res = await simulate(user, order.id, 'rejected');
    expect(res.body.order.status).toBe('FAILED');
    expect(await ownedCount(user.email)).toBe(0);
  });
});

describe('descuentos por cantidad (Tu web)', () => {
  it('el dueño los guarda, se publican en /api/site y vacíos los apaga', async () => {
    const ctx = await setup();
    const owner = await verifiedUser(ctx.app, ctx.mailer);
    await prisma.user.update({ where: { email: owner.email }, data: { role: 'ADMIN' } });
    const put = (discountTiers: unknown) =>
      owner.agent
        .put('/api/creator/site/settings')
        .set('X-CSRF-Token', owner.csrfToken)
        .send({ discountTiers });

    const tiers = [
      { minPhotos: 3, percent: 10 },
      { minPhotos: 10, percent: 20 },
    ];
    const saved = await put(tiers);
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({ discountTiers: tiers });
    expect((await request(ctx.app).get('/api/site')).body.discountTiers).toEqual(tiers);

    expect((await put([])).body).toEqual({ discountTiers: [] });
    expect((await request(ctx.app).get('/api/site')).body.discountTiers).toEqual([]);
  });

  it('rechaza escalones inválidos sin tocar los vigentes', async () => {
    const ctx = await setup();
    await setTiers(ctx, [{ minPhotos: 4, percent: 5 }]);
    const owner = await verifiedUser(ctx.app, ctx.mailer);
    await prisma.user.update({ where: { email: owner.email }, data: { role: 'ADMIN' } });
    const put = (body: object) =>
      owner.agent.put('/api/creator/site/settings').set('X-CSRF-Token', owner.csrfToken).send(body);

    const bad: object[] = [
      { discountTiers: [{ minPhotos: 1, percent: 10 }] }, // desde 2 fotos
      { discountTiers: [{ minPhotos: 2, percent: 0 }] },
      { discountTiers: [{ minPhotos: 2, percent: 95 }] }, // máximo 90 %
      { discountTiers: [{ minPhotos: 2, percent: 10.5 }] },
      // Cada escalón pide más fotos y da más descuento que el anterior.
      {
        discountTiers: [
          { minPhotos: 5, percent: 10 },
          { minPhotos: 3, percent: 20 },
        ],
      },
      {
        discountTiers: [
          { minPhotos: 3, percent: 20 },
          { minPhotos: 5, percent: 10 },
        ],
      },
      {
        discountTiers: Array.from({ length: 6 }, (_, i) => ({ minPhotos: i + 2, percent: i + 1 })),
      },
      { discountTiers: [], extra: true },
      {},
    ];
    for (const body of bad) expect((await put(body)).status).toBe(400);
    expect((await request(ctx.app).get('/api/site')).body.discountTiers).toEqual([
      { minPhotos: 4, percent: 5 },
    ]);
    await setTiers(ctx, []);
  });
});
