import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { PaymentsConfig } from '../src/config/app-config.js';
import {
  mercadoPagoSignature,
  MP_REQUEST_ID_HEADER,
  MP_SIGNATURE_HEADER,
} from '../src/modules/payments/mercadopago-provider.js';
import {
  STRIPE_SIGNATURE_HEADER,
  stripeSignature,
} from '../src/modules/payments/stripe-provider.js';
import {
  balanceOf,
  createPackage,
  expectLedgerConsistent,
  startPurchase,
  unlock,
  uploadImage,
} from './coins-helpers.js';
import { fakeGateway } from './fake-gateway.js';
import { createTestApp, prisma, verifiedCreator, verifiedUser } from './helpers.js';

type App = ReturnType<typeof createTestApp>['app'];
const common = { webhookBaseUrl: 'https://api.ejemplo.com', webhookToleranceSeconds: 300 };

// ---------------- Stripe ----------------

const STRIPE_SECRET = 'whsec_test_integracion';
const stripeConfig: PaymentsConfig = {
  ...common,
  provider: 'stripe',
  secretKey: 'sk_test_integracion',
  webhookSecret: STRIPE_SECRET,
};

function stripeWebhook(app: App, type: string, object: Record<string, unknown>) {
  const body = JSON.stringify({ id: `evt_${type}`, type, data: { object } });
  const t = Math.floor(Date.now() / 1000);
  return request(app)
    .post('/api/webhooks/payments/stripe')
    .set('Content-Type', 'application/json')
    .set(STRIPE_SIGNATURE_HEADER, `t=${String(t)},v1=${stripeSignature(STRIPE_SECRET, t, body)}`)
    .send(body);
}

const paidSession = (purchase: { id: string; priceCents: number }, paymentIntent: string) => ({
  id: `cs_${purchase.id}`,
  client_reference_id: purchase.id,
  payment_status: 'paid',
  amount_total: purchase.priceCents,
  currency: 'ars',
  payment_intent: paymentIntent,
});

async function stripeSetup() {
  const gateway = fakeGateway(() => ({
    body: { id: 'cs_test', url: 'https://checkout.stripe.com/c/pay/cs_test' },
  }));
  const ctx = createTestApp({ config: { payments: stripeConfig }, fetch: gateway.fetch });
  const user = await verifiedUser(ctx.app, ctx.mailer);
  return { ...ctx, gateway, user };
}

describe('Stripe de punta a punta', () => {
  it('la compra manda a Stripe y se acredita solo con el webhook firmado', async () => {
    const { app, gateway, user } = await stripeSetup();
    const pack = await createPackage(100, 150000);

    const res = await user.agent
      .post('/api/wallet/purchases')
      .set('X-CSRF-Token', user.csrfToken)
      .send({ packageId: pack.id });
    expect(res.status).toBe(201);
    expect(res.body.checkoutUrl).toBe('https://checkout.stripe.com/c/pay/cs_test');
    const form = new URLSearchParams(gateway.calls[0]?.body);
    expect(form.get('success_url')).toBe(
      `http://localhost:5173/pagos/resultado/${String(res.body.purchase.id)}`,
    );
    expect(await balanceOf(user)).toBe(0);

    const session = paidSession(res.body.purchase as { id: string; priceCents: number }, 'pi_a1');
    const first = await stripeWebhook(app, 'checkout.session.completed', session);
    expect(first.body.outcome).toBe('credited');
    const again = await stripeWebhook(app, 'checkout.session.completed', session);
    expect(again.body.outcome).toBe('already_credited');
    expect(await balanceOf(user)).toBe(100);
  });

  it('una devolución total quita las coins una sola vez', async () => {
    const { app, user } = await stripeSetup();
    const { purchase } = await startPurchase(user, (await createPackage(80)).id);
    await stripeWebhook(app, 'checkout.session.completed', paidSession(purchase, 'pi_r1'));
    expect(await balanceOf(user)).toBe(80);

    const charge = { payment_intent: 'pi_r1', amount: 800, amount_refunded: 800, refunded: true };
    expect((await stripeWebhook(app, 'charge.refunded', charge)).body.outcome).toBe('reversed');
    expect((await stripeWebhook(app, 'charge.refunded', charge)).body.outcome).toBe(
      'already_reversed',
    );
    expect(await balanceOf(user)).toBe(0);

    const row = await prisma.coinPurchase.findUniqueOrThrow({ where: { id: purchase.id } });
    expect(row).toMatchObject({ status: 'REFUNDED', unrecoveredCoins: 0 });
    expect(row.refundedAt).not.toBeNull();
    const reversal = await prisma.coinTransaction.findFirstOrThrow({
      where: { coinPurchaseId: purchase.id, type: 'PURCHASE_REVERSAL' },
    });
    expect(reversal).toMatchObject({ amount: -80, balanceAfter: 0 });
    await expectLedgerConsistent(user.email);

    // Un pago aprobado que llega después de la devolución no vuelve a acreditar.
    const late = await stripeWebhook(
      app,
      'checkout.session.completed',
      paidSession(purchase, 'pi_r1'),
    );
    expect(late.body.outcome).toBe('already_reversed');
    expect(await balanceOf(user)).toBe(0);
  });

  it('contracargo de coins ya gastadas: quita lo que hay y registra lo que falta', async () => {
    const { app, mailer, user } = await stripeSetup();
    const creator = await verifiedCreator(app, mailer);
    const imageId = await uploadImage(creator, 60);
    const { purchase } = await startPurchase(user, (await createPackage(100)).id);
    await stripeWebhook(app, 'checkout.session.completed', paidSession(purchase, 'pi_cb1'));
    expect((await unlock(user, imageId)).status).toBe(201);
    expect(await balanceOf(user)).toBe(40);

    const dispute = await stripeWebhook(app, 'charge.dispute.created', {
      payment_intent: 'pi_cb1',
    });
    expect(dispute.body.outcome).toBe('reversed_with_shortfall');
    expect(await balanceOf(user)).toBe(0);
    const row = await prisma.coinPurchase.findUniqueOrThrow({ where: { id: purchase.id } });
    expect(row).toMatchObject({ status: 'REFUNDED', unrecoveredCoins: 60 });
    await expectLedgerConsistent(user.email);
  });

  it('una devolución parcial se anota (sin tocar coins) y no se suma dos veces', async () => {
    const { app, user } = await stripeSetup();
    const { purchase } = await startPurchase(user, (await createPackage(50)).id);
    await stripeWebhook(app, 'checkout.session.completed', paidSession(purchase, 'pi_p1'));
    const charge = { payment_intent: 'pi_p1', amount: 500, amount_refunded: 200, refunded: false };

    const first = await stripeWebhook(app, 'charge.refunded', charge);
    expect(first.body.outcome).toBe('partial_refund_recorded');
    expect((await stripeWebhook(app, 'charge.refunded', charge)).body.outcome).toBe(
      'already_recorded',
    );
    const second = { ...charge, amount_refunded: 300 };
    expect((await stripeWebhook(app, 'charge.refunded', second)).body.outcome).toBe(
      'partial_refund_recorded',
    );
    // Un aviso viejo (llega tarde, con menos devuelto) no baja el total.
    expect((await stripeWebhook(app, 'charge.refunded', charge)).body.outcome).toBe(
      'already_recorded',
    );

    const row = await prisma.coinPurchase.findUniqueOrThrow({ where: { id: purchase.id } });
    expect(row).toMatchObject({ status: 'PAID', refundedCents: 300 });
    expect(await balanceOf(user)).toBe(50);

    // Si después se devuelve el resto, es una devolución total: se quitan las coins.
    const full = { ...charge, amount_refunded: 500, refunded: true };
    expect((await stripeWebhook(app, 'charge.refunded', full)).body.outcome).toBe('reversed');
    expect(await balanceOf(user)).toBe(0);
    await expectLedgerConsistent(user.email);
  });

  it('un contracargo ganado queda marcado para devolver las coins a mano', async () => {
    const { app, user } = await stripeSetup();
    const { purchase } = await startPurchase(user, (await createPackage(30)).id);
    await stripeWebhook(app, 'checkout.session.completed', paidSession(purchase, 'pi_w1'));

    // Mientras la compra sigue acreditada, cerrar una disputa no hace nada.
    const won = { payment_intent: 'pi_w1', status: 'won' };
    expect((await stripeWebhook(app, 'charge.dispute.closed', won)).body.outcome).toBe('ignored');

    await stripeWebhook(app, 'charge.dispute.created', { payment_intent: 'pi_w1' });
    const lost = { payment_intent: 'pi_w1', status: 'lost' };
    expect((await stripeWebhook(app, 'charge.dispute.closed', lost)).body.outcome).toBe('ignored');
    expect((await stripeWebhook(app, 'charge.dispute.closed', won)).body.outcome).toBe(
      'dispute_won_recorded',
    );
    expect((await stripeWebhook(app, 'charge.dispute.closed', won)).body.outcome).toBe(
      'already_recorded',
    );

    const row = await prisma.coinPurchase.findUniqueOrThrow({ where: { id: purchase.id } });
    expect(row.status).toBe('REFUNDED');
    expect(row.disputeWonAt).not.toBeNull();
    // Las coins NO vuelven solas: lo decide el equipo con un ajuste.
    expect(await balanceOf(user)).toBe(0);
  });

  it('devoluciones de pagos desconocidos o de compras no pagadas no hacen nada', async () => {
    const { app, user } = await stripeSetup();
    const { purchase } = await startPurchase(user, (await createPackage(10)).id);
    const charge = { payment_intent: 'pi_nadie', amount: 1, amount_refunded: 1, refunded: true };
    expect((await stripeWebhook(app, 'charge.refunded', charge)).body.outcome).toBe(
      'unknown_purchase',
    );
    const status = await prisma.coinPurchase.findUniqueOrThrow({ where: { id: purchase.id } });
    expect(status.status).toBe('PENDING');
  });

  it('si Stripe falla al crear el checkout: 502 y la compra queda FAILED', async () => {
    const gateway = fakeGateway(() => ({ status: 500, body: { error: 'down' } }));
    const { app, mailer } = createTestApp({
      config: { payments: stripeConfig },
      fetch: gateway.fetch,
    });
    const user = await verifiedUser(app, mailer);
    const res = await user.agent
      .post('/api/wallet/purchases')
      .set('X-CSRF-Token', user.csrfToken)
      .send({ packageId: (await createPackage(10)).id });
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('PAYMENT_PROVIDER_ERROR');
    const purchase = await prisma.coinPurchase.findFirstOrThrow({
      where: { user: { email: user.email } },
    });
    expect(purchase.status).toBe('FAILED');
  });

  it('con Stripe no existen la simulación ni el webhook de prueba', async () => {
    const { app, user } = await stripeSetup();
    const { purchase } = await startPurchase(user, (await createPackage(10)).id);
    const simulate = await user.agent
      .post(`/api/wallet/purchases/${purchase.id}/simulate`)
      .set('X-CSRF-Token', user.csrfToken)
      .send({ outcome: 'approved' });
    expect(simulate.status).toBe(404);
    expect((await request(app).post('/api/webhooks/payments/mock').send({})).status).toBe(404);
  });

  it('un webhook mal firmado responde 400 y no acredita', async () => {
    const { app, user } = await stripeSetup();
    const { purchase } = await startPurchase(user, (await createPackage(10)).id);
    const body = JSON.stringify({
      id: 'evt_x',
      type: 'checkout.session.completed',
      data: { object: paidSession(purchase, 'pi_x') },
    });
    const t = Math.floor(Date.now() / 1000);
    const res = await request(app)
      .post('/api/webhooks/payments/stripe')
      .set('Content-Type', 'application/json')
      .set(STRIPE_SIGNATURE_HEADER, `t=${String(t)},v1=${stripeSignature('whsec_falso', t, body)}`)
      .send(body);
    expect(res.status).toBe(400);
    expect(await balanceOf(user)).toBe(0);
  });
});

// ---------------- Mercado Pago ----------------

const MP_SECRET = 'clave-secreta-integracion-mp';
const mpConfig: PaymentsConfig = {
  ...common,
  provider: 'mercadopago',
  accessToken: 'TEST-integracion',
  webhookSecret: MP_SECRET,
};

interface MpPayment {
  id: number;
  status: string;
  external_reference: string;
  transaction_amount: number;
  transaction_amount_refunded?: number;
  currency_id: string;
}

async function mpSetup() {
  const payments = new Map<string, MpPayment>();
  let apiDown = false;
  const gateway = fakeGateway((call) => {
    if (apiDown) return { status: 503, body: { message: 'unavailable' } };
    if (call.url.endsWith('/checkout/preferences')) {
      return {
        body: {
          id: 'pref-1',
          init_point: 'https://www.mercadopago.com.ar/checkout?pref_id=pref-1',
        },
      };
    }
    const id = call.url.split('/').at(-1) ?? '';
    const payment = payments.get(id);
    return payment ? { body: payment } : { status: 404, body: { message: 'not found' } };
  });
  const ctx = createTestApp({ config: { payments: mpConfig }, fetch: gateway.fetch });
  const user = await verifiedUser(ctx.app, ctx.mailer);
  return {
    ...ctx,
    gateway,
    user,
    payments,
    setApiDown: (down: boolean) => {
      apiDown = down;
    },
  };
}

function mpNotify(app: App, paymentId: number) {
  const dataId = String(paymentId);
  const ts = String(Math.floor(Date.now() / 1000));
  const requestId = `req-${dataId}-${ts}`;
  const v1 = mercadoPagoSignature(MP_SECRET, { dataId, requestId, ts });
  return request(app)
    .post(`/api/webhooks/payments/mercadopago?data.id=${dataId}&type=payment`)
    .set('Content-Type', 'application/json')
    .set(MP_SIGNATURE_HEADER, `ts=${ts},v1=${v1}`)
    .set(MP_REQUEST_ID_HEADER, requestId)
    .send({ action: 'payment.updated', type: 'payment', data: { id: dataId } });
}

describe('Mercado Pago de punta a punta', () => {
  it('crea la preferencia y acredita cuando la API confirma el pago aprobado', async () => {
    const { app, gateway, user, payments } = await mpSetup();
    const { purchase } = await startPurchase(user, (await createPackage(100, 150050)).id);
    const preference = JSON.parse(gateway.calls[0]?.body ?? '{}') as {
      notification_url: string;
      back_urls: { success: string };
    };
    expect(preference.notification_url).toBe(
      'https://api.ejemplo.com/api/webhooks/payments/mercadopago',
    );
    expect(preference.back_urls.success).toBe(
      `http://localhost:5173/pagos/resultado/${purchase.id}`,
    );

    payments.set('555', {
      id: 555,
      status: 'approved',
      external_reference: purchase.id,
      transaction_amount: 1500.5,
      currency_id: 'ARS',
    });
    expect((await mpNotify(app, 555)).body.outcome).toBe('credited');
    expect((await mpNotify(app, 555)).body.outcome).toBe('already_credited');
    expect(await balanceOf(user)).toBe(100);
  });

  it('pago pendiente no acredita; cuando pasa a aprobado, sí', async () => {
    const { app, user, payments } = await mpSetup();
    const { purchase } = await startPurchase(user, (await createPackage(20, 2000)).id);
    const payment = {
      id: 600,
      status: 'in_process',
      external_reference: purchase.id,
      transaction_amount: 20,
      currency_id: 'ARS',
    };
    payments.set('600', payment);
    expect((await mpNotify(app, 600)).body.outcome).toBe('ignored');
    payments.set('600', { ...payment, status: 'approved' });
    expect((await mpNotify(app, 600)).body.outcome).toBe('credited');
    expect(await balanceOf(user)).toBe(20);
  });

  it('si la API de Mercado Pago no responde: 503 (reintenta después) y no acredita', async () => {
    const { app, user, payments, setApiDown } = await mpSetup();
    const { purchase } = await startPurchase(user, (await createPackage(30, 3000)).id);
    payments.set('700', {
      id: 700,
      status: 'approved',
      external_reference: purchase.id,
      transaction_amount: 30,
      currency_id: 'ARS',
    });
    setApiDown(true);
    expect((await mpNotify(app, 700)).status).toBe(503);
    expect(await balanceOf(user)).toBe(0);
    setApiDown(false);
    expect((await mpNotify(app, 700)).body.outcome).toBe('credited');
  });

  it('el monto que informa la API tiene que coincidir con la compra', async () => {
    const { app, user, payments } = await mpSetup();
    const { purchase } = await startPurchase(user, (await createPackage(50, 5000)).id);
    payments.set('800', {
      id: 800,
      status: 'approved',
      external_reference: purchase.id,
      transaction_amount: 1,
      currency_id: 'ARS',
    });
    expect((await mpNotify(app, 800)).body.outcome).toBe('amount_mismatch');
    expect(await balanceOf(user)).toBe(0);
  });

  it('una devolución en Mercado Pago quita las coins', async () => {
    const { app, user, payments } = await mpSetup();
    const { purchase } = await startPurchase(user, (await createPackage(40, 4000)).id);
    const payment = {
      id: 900,
      status: 'approved',
      external_reference: purchase.id,
      transaction_amount: 40,
      currency_id: 'ARS',
    };
    payments.set('900', payment);
    await mpNotify(app, 900);
    payments.set('900', { ...payment, status: 'refunded' });
    expect((await mpNotify(app, 900)).body.outcome).toBe('reversed');
    expect(await balanceOf(user)).toBe(0);
    await expectLedgerConsistent(user.email);
  });

  it('una devolución parcial en Mercado Pago se anota; si llega antes de acreditar, acredita igual', async () => {
    const { app, user, payments } = await mpSetup();
    const { purchase } = await startPurchase(user, (await createPackage(40, 4000)).id);
    // El primer aviso se perdió: cuando llega uno, el pago ya tiene una devolución parcial.
    payments.set('901', {
      id: 901,
      status: 'approved',
      external_reference: purchase.id,
      transaction_amount: 40,
      transaction_amount_refunded: 12.5,
      currency_id: 'ARS',
    });
    expect((await mpNotify(app, 901)).body.outcome).toBe('partial_refund_recorded');
    expect((await mpNotify(app, 901)).body.outcome).toBe('already_credited');
    expect(await balanceOf(user)).toBe(40);
    const row = await prisma.coinPurchase.findUniqueOrThrow({ where: { id: purchase.id } });
    expect(row).toMatchObject({ status: 'PAID', refundedCents: 1250 });
    await expectLedgerConsistent(user.email);
  });
});
